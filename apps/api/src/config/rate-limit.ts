const positiveInt = (raw: string | undefined, fallback: number): number => {
  if (!raw) return fallback;

  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : fallback;
};

export const rateLimitConfig = {
  authWindowMs: positiveInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  authMax: positiveInt(process.env.AUTH_RATE_LIMIT_MAX, 20),
  otpCooldownMs: positiveInt(process.env.OTP_SEND_COOLDOWN_MS, 60 * 1000),
  otpDailyLimit: positiveInt(process.env.OTP_DAILY_LIMIT, 5),
  otpDailyWindowMs: positiveInt(process.env.OTP_DAILY_WINDOW_MS, 24 * 60 * 60 * 1000),
  verifyPhoneWindowMs: positiveInt(process.env.VERIFY_CODE_PHONE_WINDOW_MS, 15 * 60 * 1000),
  verifyPhoneMax: positiveInt(process.env.VERIFY_CODE_PHONE_MAX, 10),
  verifyIpMax: positiveInt(process.env.VERIFY_CODE_IP_MAX, 30),
  metadataWindowMs: positiveInt(process.env.METADATA_RATE_LIMIT_WINDOW_MS, 60 * 1000),
  metadataMax: positiveInt(process.env.METADATA_RATE_LIMIT_MAX, 30),
};
