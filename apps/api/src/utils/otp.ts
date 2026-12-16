import { createHash, createHmac, randomInt, timingSafeEqual } from 'crypto';

const OTP_HASH_SECRET = process.env.OTP_HASH_SECRET || process.env.JWT_SECRET || '';

if (!OTP_HASH_SECRET) {
  throw new Error('OTP_HASH_SECRET or JWT_SECRET is not defined');
}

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
