import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

const set_request_id = (res: Response, requestId: string): void => {
  const locals = res.locals as Record<string, unknown> | undefined;

  if (locals) {
    locals.requestId = requestId;
  }

  if (typeof res.setHeader === 'function') {
    res.setHeader(REQUEST_ID_HEADER, requestId);
  }
};

export const get_request_id = (res: Response): string => {
  const locals = res.locals as Record<string, unknown> | undefined;
  const existing = locals?.requestId;

  if (typeof existing === 'string' && existing.length > 0) {
    return existing;
  }

  const requestId = randomUUID();
  set_request_id(res, requestId);
  return requestId;
};

export const request_id = (req: Request, res: Response, next: NextFunction): void => {
  const incoming = req.header(REQUEST_ID_HEADER);
  const requestId = incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();

  set_request_id(res, requestId);
  next();
};
