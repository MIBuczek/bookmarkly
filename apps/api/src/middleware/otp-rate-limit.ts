import { NextFunction, Request, Response } from 'express';
import { rateLimitConfig } from 'config/rate-limit';
import { createRateLimiter, phoneKeyGenerator } from 'middleware/rate-limit';

const otpCooldownLimiter = createRateLimiter({
  name: 'otp-cooldown',
  windowMs: rateLimitConfig.otpCooldownMs,
  limit: 1,
  keyGenerator: phoneKeyGenerator,
  message: 'Please wait before requesting another verification code.',
});

const otpDailyLimiter = createRateLimiter({
  name: 'otp-daily',
  windowMs: rateLimitConfig.otpDailyWindowMs,
  limit: rateLimitConfig.otpDailyLimit,
  keyGenerator: phoneKeyGenerator,
  message: 'Daily verification code limit reached. Please try again later.',
});

const limiters = [otpCooldownLimiter, otpDailyLimiter];

type TOtpRateLimitRequest = Request<unknown, unknown, unknown>;

const runLimiter = (
  limiter: ReturnType<typeof createRateLimiter>,
  req: TOtpRateLimitRequest,
  res: Response
): boolean => {
  let passed = false;
  limiter(req as Request, res, (() => {
    passed = true;
  }) as NextFunction);
  return passed;
};

export const otpSendLimiters = limiters;

export const enforceOtpSendLimit = (req: TOtpRateLimitRequest, res: Response): boolean =>
  limiters.every((limiter) => runLimiter(limiter, req, res));
