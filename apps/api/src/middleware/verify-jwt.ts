import { NextFunction, Response } from 'express';
import debug from 'debug';
import userModel from 'models/user.model';
import { verifyToken } from 'utils/auth-helpers';
import { JWTVerified } from '../types/auth';
import { JWTVerifyMiddleRequestPart } from '../types/requests';

const log = debug('app:auth-jwt-middleware');

/**
 * Middleware to authenticate incoming requests using a JSON Web Token (JWT).
 *
 * Verifies the token signature, issuer, audience, and algorithm, then loads the
 * user and compares the token version with the current `tokenVersion`. A version
 * mismatch means the token was revoked, even if the signature and expiry are valid.
 *
 * @param {JWTVerifyMiddleRequestPart} req - The incoming request object, augmented with JWT-specific fields.
 * @param {Response} res - The response object used to send a response back to the client.
 * @param {NextFunction} next - The callback to invoke the next middleware function.
 */
export const verify_jwt = async (
  req: JWTVerifyMiddleRequestPart,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    log('No Bearer token found in Authorization header');
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token);

  if (
    !decoded ||
    typeof decoded === 'string' ||
    !decoded.phone ||
    typeof decoded.version !== 'number'
  ) {
    log('JWT payload is missing required claims');
    res.status(401).json({ message: 'Invalid or expired token' });
    return;
  }

  try {
    const user = await userModel.findByPhone(decoded.phone);

    if (!user || user.tokenVersion !== decoded.version) {
      log('JWT version is no longer valid');
      res.status(401).json({ message: 'Invalid or expired token' });
      return;
    }

    req.jwt_encoded = decoded as JWTVerified;
    next();
  } catch (error) {
    log('Unable to verify token version:', error);
    res.status(503).json({ message: 'Authentication temporarily unavailable' });
  }
};
