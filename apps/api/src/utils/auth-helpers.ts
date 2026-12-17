import { Algorithm, JwtPayload, sign, verify } from 'jsonwebtoken';
import { IUser } from 'models/user.model';
import debug from 'debug';

const log = debug('app:auth-helpers');

const JWT_SECRET: string = process.env.JWT_SECRET ?? '';

if (!JWT_SECRET) {
  log('JWT_SECRET is not defined');
  throw new Error('JWT_SECRET is not defined');
}

/**
 * The maximum number of allowed attempts for a specific operation.
 * This value is typically used to limit retries or enforce constraints
 * in scenarios where repeated attempts are possible.
 *
 * @const {number}
 */
export const MAX_ATTEMPTS = 3;

export const JWT_ALGORITHM = 'HS256' as const;
export const JWT_ALGORITHMS: Algorithm[] = [JWT_ALGORITHM];
export const JWT_ISSUER = 'bookmarkly-api';
export const JWT_AUDIENCE = 'bookmarkly-app';
export const JWT_EXPIRES_IN = '24h';
export const JWT_VERIFY_OPTIONS = {
  algorithms: JWT_ALGORITHMS,
  issuer: JWT_ISSUER,
  audience: JWT_AUDIENCE,
};

/**
 * Validates if the provided phone number is in a valid international format.
 * A valid phone number:
 * - Starts with a "+" followed by a country code (non-zero digit).
 * - Contains only digits after the country code.
 * - Has a length between 9 and 15 digits (inclusive) after the "+".
 *
 * The function normalizes the phone number by:
 * - Removing any whitespace within the string.
 * - Prepending a "+" if it is missing.
 *
 * @param {string} phoneNumber - The phone number to validate.
 * @returns {boolean} True if the phone number is valid, otherwise false.
 */
export const isValidPhoneNumber = (phoneNumber: string): boolean => {
  const cleanNumber = phoneNumber.replace(/\s+/g, '');
  const normalizedNumber = cleanNumber.startsWith('+') ? cleanNumber : `+${cleanNumber}`;
  const phoneRegex = /^\+[1-9]\d{8,14}$/;
  return phoneRegex.test(normalizedNumber);
};

/**
 * Generates a JSON Web Token (JWT) for the given user.
 *
 * The token includes the user's current tokenVersion so revocation can invalidate it.
 *
 * @param {IUser} user - The user object containing the token version and identity claims.
 * @return {string} A signed JWT as a string.
 */
export function generateToken(user: IUser): string {
  return sign(
    {
      userId: user.id,
      phone: user.phone,
      version: user.tokenVersion,
    },
    JWT_SECRET,
    {
      expiresIn: JWT_EXPIRES_IN,
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }
  );
}

/**
 * Verifies the provided JSON Web Token (JWT) and returns the decoded payload if the token is valid.
 * If the token is invalid or verification fails, it returns null.
 *
 * Verification restricts the algorithm to HS256 and validates the issuer and audience.
 *
 * @param {string} token - The JWT to be verified.
 * @returns {object | null} The decoded token payload if verification is successful, or null if verification fails.
 */
export const verifyToken = (token: string): JwtPayload | string | null => {
  try {
    return verify(token, JWT_SECRET, JWT_VERIFY_OPTIONS);
  } catch (error) {
    log('JWT verification failed:', error);
    return null;
  }
};
