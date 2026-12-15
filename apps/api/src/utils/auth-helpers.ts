import { JwtPayload, sign, verify } from 'jsonwebtoken';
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
 * @param {IUser} user - The user object containing information used to generate the token. Must include `id` and `email` properties.
 * @return {string} A signed JWT as a string.
 */
export function generateToken(user: IUser): string {
  return sign(
    {
      userId: user.id,
      phone: user.phone,
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

/**
 * Verifies the provided JSON Web Token (JWT) and returns the decoded payload if the token is valid.
 * If the token is invalid or verification fails, it returns null.
 *
 * @param {string} token - The JWT to be verified.
 * @returns {object | null} The decoded token payload if verification is successful, or null if verification fails.
 */
export const verifyToken = (token: string): JwtPayload | string | null => {
  try {
    return verify(token, JWT_SECRET);
  } catch (error) {
    log('JWT verification failed:', error);
    return null;
  }
};
