import { NextFunction, Request, Response } from 'express';
import {
  createRateLimiter,
  ipKeyGenerator,
  phoneKeyGenerator,
  resetRateLimits,
} from '../rate-limit';

type TMockResponse = Response & {
  body?: unknown;
  emitFinish: () => void;
};

const makeResponse = (): TMockResponse => {
  const finishHandlers: (() => void)[] = [];
  const res = {
    statusCode: 200,
    locals: { requestId: 'req-test' },
    setHeader: jest.fn(),
    status: jest.fn((code: number) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((body: unknown) => {
      res.body = body;
      return res;
    }),
    on: jest.fn((event: string, handler: () => void) => {
      if (event === 'finish') finishHandlers.push(handler);
      return res;
    }),
    emitFinish: () => finishHandlers.forEach((handler) => handler()),
  } as unknown as TMockResponse;

  return res;
};

const makeRequest = (overrides: Partial<Request> = {}): Request =>
  ({
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
    body: {},
    ...overrides,
  }) as Request;

describe('rate-limit middleware', () => {
  afterEach(() => {
    jest.useRealTimers();
    resetRateLimits();
  });

  it('allows requests up to the limit and then returns 429 with Retry-After', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const limiter = createRateLimiter({
      name: 'unit-basic',
      windowMs: 60_000,
      limit: 2,
      keyGenerator: () => 'key',
    });
    const next = jest.fn() as NextFunction;

    const first = makeResponse();
    const second = makeResponse();
    const third = makeResponse();

    limiter(makeRequest(), first, next);
    limiter(makeRequest(), second, next);
    limiter(makeRequest(), third, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(third.status).toHaveBeenCalledWith(429);
    expect(third.setHeader).toHaveBeenCalledWith('Retry-After', '60');
    expect(third.body).toMatchObject({
      error: 'TooManyRequests',
      requestId: 'req-test',
      retryAfter: 60,
    });
  });

  it('logs the limiter name without the phone number when a limit trips', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);

    try {
      const limiter = createRateLimiter({
        name: 'unit-log',
        windowMs: 60_000,
        limit: 1,
        keyGenerator: phoneKeyGenerator,
      });

      limiter(makeRequest({ body: { phone: '+48123123123' } }), makeResponse(), jest.fn());
      limiter(makeRequest({ body: { phone: '+48123123123' } }), makeResponse(), jest.fn());

      const entry = stdout.mock.calls
        .map((call) => String(call[0]))
        .filter((line) => line.includes('rate_limit.exceeded'))
        .map((line) => JSON.parse(line))[0];

      expect(entry).toMatchObject({
        level: 'warn',
        event: 'rate_limit.exceeded',
        limiter: 'unit-log',
        requestId: 'req-test',
      });
      expect(JSON.stringify(entry)).not.toContain('48123123123');
    } finally {
      stdout.mockRestore();
    }
  });

  it('resets the window after it expires', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const limiter = createRateLimiter({
      name: 'unit-window',
      windowMs: 1_000,
      limit: 1,
      keyGenerator: () => 'key',
    });
    const next = jest.fn() as NextFunction;

    limiter(makeRequest(), makeResponse(), next);
    limiter(makeRequest(), makeResponse(), next);
    expect(next).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1_001);

    limiter(makeRequest(), makeResponse(), next);
    expect(next).toHaveBeenCalledTimes(2);
  });

  it('does not count successful responses when skipSuccessfulRequests is set', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const limiter = createRateLimiter({
      name: 'unit-skip',
      windowMs: 60_000,
      limit: 1,
      keyGenerator: () => 'key',
      skipSuccessfulRequests: true,
    });
    const next = jest.fn() as NextFunction;

    const success = makeResponse();
    limiter(makeRequest(), success, next);
    success.statusCode = 200;
    success.emitFinish();

    const afterSuccess = makeResponse();
    limiter(makeRequest(), afterSuccess, next);
    expect(next).toHaveBeenCalledTimes(2);

    afterSuccess.statusCode = 401;
    afterSuccess.emitFinish();

    const afterFailure = makeResponse();
    limiter(makeRequest(), afterFailure, next);
    expect(next).toHaveBeenCalledTimes(2);
    expect(afterFailure.status).toHaveBeenCalledWith(429);
  });

  it('uses separate buckets for different keys', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const limiter = createRateLimiter({
      name: 'unit-keys',
      windowMs: 60_000,
      limit: 1,
      keyGenerator: (req) => String(req.ip),
    });
    const next = jest.fn() as NextFunction;

    limiter(makeRequest({ ip: '1.1.1.1' }), makeResponse(), next);
    limiter(makeRequest({ ip: '2.2.2.2' }), makeResponse(), next);
    limiter(makeRequest({ ip: '1.1.1.1' }), makeResponse(), next);

    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('rate-limit key generators', () => {
  it('extracts and trims the sign-up phone', () => {
    expect(phoneKeyGenerator(makeRequest({ body: { user: { phone: ' +1234567890 ' } } }))).toBe(
      '+1234567890'
    );
  });

  it('extracts the sign-in phone', () => {
    expect(phoneKeyGenerator(makeRequest({ body: { phone: '+1234567890' } }))).toBe('+1234567890');
  });

  it('falls back to the IP when the phone is missing', () => {
    expect(phoneKeyGenerator(makeRequest({ ip: '3.3.3.3', body: {} }))).toBe('ip:3.3.3.3');
  });

  it('uses the request IP and falls back to the socket address', () => {
    expect(ipKeyGenerator(makeRequest({ ip: '4.4.4.4' }))).toBe('4.4.4.4');
    expect(
      ipKeyGenerator(
        makeRequest({ ip: undefined, socket: { remoteAddress: '5.5.5.5' } as Request['socket'] })
      )
    ).toBe('5.5.5.5');
  });
});
