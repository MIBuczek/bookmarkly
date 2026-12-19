import { NextFunction, Request, RequestHandler, Response } from 'express';
import createError, { isHttpError } from 'http-errors';
import debug from 'debug';
import type { TApiErrorCode, TApiErrorResponse } from '@bookmarkly/shared/types';
import { env } from 'config/env';
import { ValidationError } from 'utils/validation';
import { get_request_id } from 'middleware/request-id';
import { track_exception } from 'config/telemetry';
import { log_error, log_event } from 'utils/log';

const log = debug('app:error-handler');

const ERROR_CODES: Record<number, TApiErrorCode> = {
  400: 'BadRequest',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'NotFound',
  409: 'Conflict',
  413: 'PayloadTooLarge',
  422: 'UnprocessableEntity',
  429: 'TooManyRequests',
  500: 'InternalServerError',
  502: 'BadGateway',
  503: 'ServiceUnavailable',
  504: 'GatewayTimeout',
};

const DOMAIN_NOT_FOUND_MESSAGES = new Set([
  'Link not found',
  'User not found',
  'User no longer exists',
]);

const is_object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const is_malformed_json = (err: unknown): boolean =>
  err instanceof SyntaxError && is_object(err) && 'body' in err;

const is_payload_too_large = (err: unknown): boolean =>
  is_object(err) && err.type === 'entity.too.large';

const is_cosmos_not_found = (err: unknown): boolean => {
  if (!is_object(err)) return false;

  return err.code === 404 || err.code === 'NotFound' || err.statusCode === 404;
};

const resolve_status = (err: unknown): number => {
  if (is_malformed_json(err) || is_payload_too_large(err))
    return is_payload_too_large(err) ? 413 : 400;
  if (isHttpError(err)) return err.status;
  if (is_cosmos_not_found(err)) return 404;
  if (err instanceof Error && DOMAIN_NOT_FOUND_MESSAGES.has(err.message)) return 404;

  if (is_object(err)) {
    if (typeof err.status === 'number') return err.status;
    if (typeof err.statusCode === 'number') return err.statusCode;
  }

  return 500;
};

const resolve_message = (err: unknown, status: number): string => {
  if (is_malformed_json(err)) return 'Malformed JSON request body';
  if (is_payload_too_large(err)) return 'Request body is too large';
  if (!isHttpError(err) && is_cosmos_not_found(err)) return 'Resource not found';
  if (status >= 500 && env.NODE_ENV === 'production') return 'Internal Server Error';

  if (err instanceof Error) return err.message;
  if (is_object(err) && 'message' in err) return String(err.message);

  return 'Internal Server Error';
};

const resolve_code = (err: unknown, status: number): TApiErrorCode => {
  if (err instanceof ValidationError) return 'ValidationError';
  return ERROR_CODES[status] ?? (status >= 500 ? 'InternalServerError' : 'Error');
};

/**
 * Global error handling middleware.
 * Returns a stable JSON error shape with a request ID. Internal error messages
 * are replaced with a generic response in production.
 */
export const global_error_handler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  const status = resolve_status(err);
  const requestId = get_request_id(res);
  const message = resolve_message(err, status);
  const code = resolve_code(err, status);
  const details = err instanceof ValidationError ? err.details : undefined;
  const stack = err instanceof Error && env.NODE_ENV === 'development' ? err.stack : undefined;

  if (status >= 500) {
    log_error('request_failed', err, { requestId, status, code });

    if (err instanceof Error) {
      track_exception(err, { requestId, code });
    }
  } else {
    log('Request failed status=%d code=%s requestId=%s', status, code, requestId, err);
    log_event('warn', 'request_failed', { requestId, status, code });
  }

  const body: TApiErrorResponse = {
    error: code,
    message,
    requestId,
    ...(details && { details }),
    ...(stack && { stack }),
  };

  res.status(status).json(body);
};

/**
 * Returns a JSON 404 for routes that do not match the API router.
 */
export const not_found_handler = (_req: Request, _res: Response, next: NextFunction): void => {
  next(createError(404, 'Route not found'));
};

type TAsyncHandler<Req extends Request, Res extends Response> = (
  req: Req,
  res: Res,
  next: NextFunction
) => unknown | Promise<unknown>;

/**
 * Utility to wrap async route handlers and pass errors to the global handler.
 * This eliminates the need for try-catch blocks in every controller.
 */
export function catch_async<Req extends Request = Request, Res extends Response = Response>(
  fn: TAsyncHandler<Req, Res>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req as Req, res as Res, next)).catch(next);
  };
}
