import { NextFunction, Request, Response } from 'express';
import { get_request_id } from 'middleware/request-id';
import { record_event } from 'config/telemetry';
import { log_event } from 'utils/log';
import debug from 'debug';

const log = debug('app:rate-limit');

export type TRateLimitOptions = {
  name: string;
  windowMs: number;
  limit: number;
  keyGenerator: (req: Request) => string;
  message?: string;
  skipSuccessfulRequests?: boolean;
};

type TRateLimitBucket = {
  count: number;
  resetAt: number;
};

const stores = new Map<string, Map<string, TRateLimitBucket>>();
let lastSweep = 0;

const sweepExpired = (now: number): void => {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;

  for (const store of stores.values()) {
    for (const [key, bucket] of store) {
      if (bucket.resetAt <= now) store.delete(key);
    }
  }
};

export const ipKeyGenerator = (req: Request): string =>
  req.ip ?? req.socket.remoteAddress ?? 'unknown';

export const phoneKeyGenerator = (req: Request): string => {
  const body = req.body as { user?: { phone?: unknown }; phone?: unknown } | undefined;
  const candidate = body?.user?.phone ?? body?.phone;

  if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  return `ip:${ipKeyGenerator(req)}`;
};

/**
 * Creates a fixed-window in-memory limiter.
 *
 * A shared limiter instance uses one store, so the OTP cooldown and daily cap
 * apply across both sign-up and sign-in. `skipSuccessfulRequests` counts only
 * failed responses, which turns verify-code into a temporary failure lockout.
 */
export const createRateLimiter = (options: TRateLimitOptions) => {
  const store = new Map<string, TRateLimitBucket>();
  stores.set(options.name, store);
  const message = options.message ?? 'Too many requests. Please try again later.';

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    sweepExpired(now);

    const key = options.keyGenerator(req);
    let bucket = store.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      store.set(key, bucket);
    }

    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    if (bucket.count >= options.limit) {
      log('rate limit hit name=%s retryAfter=%ds', options.name, retryAfter);
      log_event('warn', 'rate_limit.exceeded', {
        limiter: options.name,
        requestId: get_request_id(res),
        retryAfter,
      });
      record_event('rate_limit.exceeded', { limiter: options.name });
      res.setHeader('Retry-After', String(retryAfter));
      res.setHeader('RateLimit-Limit', String(options.limit));
      res.setHeader('RateLimit-Remaining', '0');
      res.setHeader('RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));
      res.status(429).json({
        error: 'TooManyRequests',
        message,
        requestId: get_request_id(res),
        retryAfter,
      });
      return;
    }

    bucket.count += 1;
    res.setHeader('RateLimit-Limit', String(options.limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, options.limit - bucket.count)));
    res.setHeader('RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (options.skipSuccessfulRequests) {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          const current = store.get(key);
          if (current && current.resetAt > Date.now()) {
            current.count = Math.max(0, current.count - 1);
          }
        }
      });
    }

    next();
  };
};

export const resetRateLimits = (): void => {
  for (const store of stores.values()) store.clear();
  lastSweep = 0;
};
