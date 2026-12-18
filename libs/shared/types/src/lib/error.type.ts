export type TApiErrorCode =
  | 'BadRequest'
  | 'Unauthorized'
  | 'Forbidden'
  | 'NotFound'
  | 'Conflict'
  | 'PayloadTooLarge'
  | 'UnprocessableEntity'
  | 'TooManyRequests'
  | 'InternalServerError'
  | 'BadGateway'
  | 'ServiceUnavailable'
  | 'GatewayTimeout'
  | 'ValidationError'
  | 'Error';

export type TApiErrorDetail = {
  path: string;
  message: string;
};

export type TApiErrorResponse = {
  error: TApiErrorCode;
  message: string;
  requestId: string;
  details?: TApiErrorDetail[];
  retryAfter?: number;
  stack?: string;
};
