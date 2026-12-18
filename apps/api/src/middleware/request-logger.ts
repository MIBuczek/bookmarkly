import { NextFunction, Request, Response } from 'express';
import { get_request_id } from 'middleware/request-id';
import type { BaseRequest } from 'types/requests';
import { hash_user_id, log_event } from 'utils/log';

const route_of = (req: Request): string => {
  const route = (req as Request & { route?: { path?: string } }).route;

  return route?.path ? `${req.baseUrl}${route.path}` : req.path;
};

const level_of = (status: number): 'info' | 'warn' | 'error' => {
  if (status >= 500) return 'error';
  if (status >= 400) return 'warn';

  return 'info';
};

/**
 * Emits one JSON line per completed request with the request id, the matched route
 * template, the status, and the duration. The phone number is replaced by a keyed
 * hash, and no headers are logged, so tokens and cookies never reach the log store.
 */
export const request_logger = (req: BaseRequest, res: Response, next: NextFunction): void => {
  const started = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;

    log_event(level_of(res.statusCode), 'request', {
      requestId: get_request_id(res),
      method: req.method,
      route: route_of(req),
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      userId: hash_user_id(req.jwt_encoded?.phone),
    });
  });

  next();
};
