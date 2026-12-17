import { NextFunction, Request, Response } from 'express';
import { isHttpError } from 'http-errors';
import debug from 'debug';
import { ValidationError } from 'utils/validation';

const log = debug('app:error-handler');

/**
 * Global error handling middleware.
 * Catches all errors thrown in the application and sends a formatted JSON response.
 */
export const global_error_handler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  log('Error caught by global handler:', err);

  if (err instanceof ValidationError) {
    return res.status(400).json({
      error: err.name,
      message: err.message,
      details: err.details,
    });
  }

  if (isHttpError(err)) {
    return res.status(err.status).json({
      error: err.name,
      message: err.message,
    });
  }

  const isErrorObject = typeof err === 'object' && err !== null;
  const status =
    isErrorObject && 'status' in err && typeof err.status === 'number' ? err.status : 500;
  const message =
    err instanceof Error
      ? err.message
      : isErrorObject && 'message' in err
        ? String(err.message)
        : 'Internal Server Error';
  const stack = err instanceof Error ? err.stack : undefined;

  res.status(status).json({
    error: status === 500 ? 'InternalServerError' : 'Error',
    message: message,
    ...(process.env.NODE_ENV === 'development' && { stack }),
  });
};

/**
 * Utility to wrap async route handlers and pass errors to the global handler.
 * This eliminates the need for try-catch blocks in every controller.
 */
export function catch_async(fn: any) {
  return function (req: Request, res: Response, next: NextFunction) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
