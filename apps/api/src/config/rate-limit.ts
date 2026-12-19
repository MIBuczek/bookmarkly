import { env } from 'config/env';

export const rateLimitConfig = {
  authWindowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  authMax: env.AUTH_RATE_LIMIT_MAX,
  otpCooldownMs: env.OTP_SEND_COOLDOWN_MS,
  otpDailyLimit: env.OTP_DAILY_LIMIT,
  otpDailyWindowMs: env.OTP_DAILY_WINDOW_MS,
  verifyPhoneWindowMs: env.VERIFY_CODE_PHONE_WINDOW_MS,
  verifyPhoneMax: env.VERIFY_CODE_PHONE_MAX,
  verifyIpMax: env.VERIFY_CODE_IP_MAX,
  metadataWindowMs: env.METADATA_RATE_LIMIT_WINDOW_MS,
  metadataMax: env.METADATA_RATE_LIMIT_MAX,
};
