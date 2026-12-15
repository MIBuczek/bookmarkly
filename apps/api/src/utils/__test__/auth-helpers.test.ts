import { generateToken, isValidPhoneNumber } from '../auth-helpers';
import { sign } from 'jsonwebtoken';

// Mock jsonwebtoken sign
jest.mock('jsonwebtoken', () => ({
  sign: jest.fn(),
}));

describe('Auth Helpers', () => {
  describe('isValidPhoneNumber', () => {
    it('should return true for valid international phone numbers', () => {
      expect(isValidPhoneNumber('+1234567890')).toBe(true);
      expect(isValidPhoneNumber('+48123456789')).toBe(true);
    });

    it('should normalize and return true if "+" is missing but number is otherwise valid', () => {
      expect(isValidPhoneNumber('1234567890')).toBe(true);
    });

    it('should handle whitespace correctly', () => {
      expect(isValidPhoneNumber('+1 234 567 890')).toBe(true);
    });

    it('should return false for numbers starting with 0 after +', () => {
      expect(isValidPhoneNumber('+0123456789')).toBe(false);
    });

    it('should return false for numbers that are too short (less than 9 digits)', () => {
      expect(isValidPhoneNumber('+1234567')).toBe(false);
    });

    it('should return false for numbers that are too long (more than 15 digits)', () => {
      expect(isValidPhoneNumber('+1234567890123456')).toBe(false);
    });

    it('should return false for non-numeric characters (other than + or space)', () => {
      expect(isValidPhoneNumber('+123-456-789')).toBe(false);
      expect(isValidPhoneNumber('phone123456789')).toBe(false);
    });
  });

  describe('generateToken', () => {
    const mockUser = {
      id: 'user-123',
      phone: '+1234567890',
      email: 'test@test.com',
    } as any;

    const originalEnv = process.env;

    beforeEach(() => {
      jest.clearAllMocks();
      process.env = { ...originalEnv, JWT_SECRET: 'test-secret' };
    });

    afterAll(() => {
      process.env = originalEnv;
    });

    it('should call sign with correct payload and secret', () => {
      generateToken(mockUser);

      expect(sign).toHaveBeenCalledWith(
        {
          userId: mockUser.id,
          phone: mockUser.phone,
        },
        'test-secret',
        { expiresIn: '24h' }
      );
    });

    it('should use fallback secret if JWT_SECRET is missing', () => {
      delete process.env.JWT_SECRET;

      generateToken(mockUser);

      expect(sign).toHaveBeenCalledWith(expect.any(Object), 'test-secret', expect.any(Object));
    });
  });
});
