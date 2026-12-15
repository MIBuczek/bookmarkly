import { NextFunction, Response } from 'express';
import { verify } from 'jsonwebtoken';
import debug from 'debug';
import { JWTVerified } from '../types/auth';
import { JWTVerifyMiddleRequestPart } from '../types/requests';

const log = debug('app:auth-jwt-middleware');

/**
 * Middleware to authenticate incoming requests using a JSON Web Token (JWT).
 *
 * Checks for the presence of a JWT token in the cookies of the incoming request. If the token is
 * missing, or if the token verification fails, an unauthorized (401) response is returned.
 * Otherwise, the decoded token is attached to the `req.user` property, and the next middleware
 * function in the stack is called.
 *
 * @param {JWTVerifyMiddleRequestPart} req - The incoming request object, augmented with JWT-specific fields.
 * @param {Response} res - The response object used to send a response back to the client.
 * @param {NextFunction} next - The callback to invoke the next middleware function.
 */
export const verify_jwt = (req: JWTVerifyMiddleRequestPart, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    log('No Bearer token found in Authorization header');
    return res.status(401).json({ message: 'Authentication required' });
  }

  const token = authHeader.split(' ')[1];

  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error('JWT_SECRET is not defined');
  }

  try {
    req.jwt_encoded = verify(token, secret) as JWTVerified & { version: number };
    next();
  } catch (error) {
    log('JWT verification failed:', error);
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};
