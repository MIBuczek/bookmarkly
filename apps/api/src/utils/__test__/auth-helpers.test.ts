import {
  generateToken,
  isValidPhoneNumber,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_EXPIRES_IN,
  JWT_ISSUER,
  JWT_VERIFY_OPTIONS,
  verifyToken,
} from '../auth-helpers';
import { sign, verify } from 'jsonwebtoken';

// Mock jsonwebtoken signing and verification
jest.mock('jsonwebtoken', () => ({
  sign: jest.fn(),
  verify: jest.fn(),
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
      tokenVersion: 0,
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
          version: mockUser.tokenVersion,
        },
        'test-secret',
        {
          expiresIn: JWT_EXPIRES_IN,
          algorithm: JWT_ALGORITHM,
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        }
      );
    });

    it('should throw when JWT_SECRET is missing at module load', () => {
      const originalSecret = process.env.JWT_SECRET;
      delete process.env.JWT_SECRET;
      jest.resetModules();

      expect(() => {
        jest.isolateModules(() => {
          jest.requireActual('../auth-helpers');
        });
      }).toThrow('JWT_SECRET is not defined');

      process.env.JWT_SECRET = originalSecret;
    });
  });

  describe('verifyToken', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should return the decoded payload for a valid token', () => {
      const payload = { phone: '+1234567890', userId: 'user-123', version: 0 };
      (verify as jest.Mock).mockReturnValue(payload);

      expect(verifyToken('valid-token')).toEqual(payload);
      expect(verify).toHaveBeenCalledWith('valid-token', 'test-secret', JWT_VERIFY_OPTIONS);
    });

    it('should return null when verification fails', () => {
      (verify as jest.Mock).mockImplementation(() => {
        throw new Error('invalid token');
      });

      expect(verifyToken('invalid-token')).toBeNull();
    });
  });
});
