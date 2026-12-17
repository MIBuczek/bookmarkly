import { generateOTPCode, hashOTP, otpDocumentId, otpMatches } from '../otp';

describe('OTP utilities', () => {
  it('generates a six-digit numeric code', () => {
    for (let i = 0; i < 50; i += 1) {
      expect(generateOTPCode()).toMatch(/^\d{6}$/);
    }
  });

  it('hashes deterministically and distinguishes different codes', () => {
    expect(hashOTP('123456')).toBe(hashOTP('123456'));
    expect(hashOTP('123456')).not.toBe(hashOTP('654321'));
    expect(hashOTP('123456')).toMatch(/^[a-f0-9]{64}$/);
  });

  it('compares candidate codes against the stored hash', () => {
    const storedHash = hashOTP('123456');

    expect(otpMatches('123456', storedHash)).toBe(true);
    expect(otpMatches('654321', storedHash)).toBe(false);
    expect(otpMatches('123456', undefined)).toBe(false);
    expect(otpMatches('123456', 'not-a-hex-hash')).toBe(false);
    expect(otpMatches(123456 as unknown as string, storedHash)).toBe(false);
  });

  it('derives one stable document ID per phone', () => {
    expect(otpDocumentId('+1234567890')).toBe(otpDocumentId('+1234567890'));
    expect(otpDocumentId('+1234567890')).not.toBe(otpDocumentId('+1987654321'));
    expect(otpDocumentId('+1234567890')).toMatch(/^otp_[a-f0-9]{64}$/);
  });
});
