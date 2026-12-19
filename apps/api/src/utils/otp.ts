import { createHash, createHmac, randomInt, timingSafeEqual } from 'crypto';
import { env } from 'config/env';

const OTP_HASH_SECRET = env.OTP_HASH_SECRET || env.JWT_SECRET;

export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MINUTES = 5;

export const generateOTPCode = (): string =>
  randomInt(10 ** (OTP_LENGTH - 1), 10 ** OTP_LENGTH).toString();

export const hashOTP = (otp: string): string =>
  createHmac('sha256', OTP_HASH_SECRET).update(otp).digest('hex');

export const otpMatches = (candidate: string, storedHash: string | undefined): boolean => {
  if (typeof candidate !== 'string' || typeof storedHash !== 'string' || !storedHash) {
    return false;
  }

  const candidateHash = Buffer.from(hashOTP(candidate), 'hex');
  const expectedHash = Buffer.from(storedHash, 'hex');

  return (
    candidateHash.length === expectedHash.length && timingSafeEqual(candidateHash, expectedHash)
  );
};

export const otpDocumentId = (phone: string): string =>
  `otp_${createHash('sha256').update(phone).digest('hex')}`;
