import { catch_async, global_error_handler, not_found_handler } from '../error-handler';
import { NextFunction, Request, Response } from 'express';
import createError from 'http-errors';
import { env } from 'config/env';
import { ValidationError } from 'utils/validation';

describe('Error Handler Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response> & { locals: Record<string, unknown> };
  let nextFunction: NextFunction;
  let consoleErrorSpy: jest.SpyInstance;
  let stderrSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    nextFunction = jest.fn();
    mockRequest = {};
    mockResponse = {
      locals: { requestId: 'req-test' },
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
    };
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    stderrSpy = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    stderrSpy.mockRestore();
    env.NODE_ENV = 'test';
  });

  const handle = (error: unknown) =>
    global_error_handler(error, mockRequest as Request, mockResponse as Response, nextFunction);

  describe('global_error_handler', () => {
    it('maps http errors to stable codes and includes the request id', () => {
      handle(createError(404, 'User not found'));

      expect(mockResponse.status).toHaveBeenCalledWith(404);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'NotFound',
        message: 'User not found',
        requestId: 'req-test',
      });
    });

    it('returns the stable validation error shape', () => {
      const error = new ValidationError([{ path: 'link.url', message: 'Invalid URL' }]);

      handle(error);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'ValidationError',
        message: 'Invalid request payload',
        requestId: 'req-test',
        details: [{ path: 'link.url', message: 'Invalid URL' }],
      });
    });

    it('keeps the internal message outside production', () => {
      handle(new Error('Database connection failed'));

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'Database connection failed',
        requestId: 'req-test',
      });
    });

    it('hides internal messages in production and logs the full error', () => {
      env.NODE_ENV = 'production';
      const error = new Error('Cosmos endpoint account=bookmarkly-prod query=SELECT');

      handle(error);

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'Internal Server Error',
        requestId: 'req-test',
      });
      expect(JSON.parse(String(stderrSpy.mock.calls[0][0]))).toMatchObject({
        level: 'error',
        event: 'request_failed',
        requestId: 'req-test',
        status: 500,
        error: { message: error.message },
      });
    });

    it('includes stack trace in development mode', () => {
      env.NODE_ENV = 'development';

      handle(new Error('Debug this'));

      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Debug this',
          stack: expect.any(String),
        })
      );
    });

    it('maps a numeric status from a non-Error object', () => {
      handle({ status: 422, message: 'Unprocessable request' });

      expect(mockResponse.status).toHaveBeenCalledWith(422);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'UnprocessableEntity',
        message: 'Unprocessable request',
        requestId: 'req-test',
      });
    });

    it('uses 500 when an object status is not numeric', () => {
      handle({ status: '422', message: 'Bad status' });

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'Bad status',
        requestId: 'req-test',
      });
    });

    it('handles null errors as internal server errors', () => {
      handle(null);

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'Internal Server Error',
        requestId: 'req-test',
      });
    });

    it('handles unknown error types gracefully', () => {
      handle('Something went wrong string');

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'Internal Server Error',
        requestId: 'req-test',
      });
    });

    it('returns a stable 400 for malformed JSON', () => {
      const error = new SyntaxError('Unexpected token } in JSON at position 1') as SyntaxError & {
        body: string;
      };
      error.body = '{"phone":}';

      handle(error);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'BadRequest',
        message: 'Malformed JSON request body',
        requestId: 'req-test',
      });
    });

    it('returns 413 for an oversized request body', () => {
      handle({ type: 'entity.too.large', status: 413, message: 'request entity too large' });

      expect(mockResponse.status).toHaveBeenCalledWith(413);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'PayloadTooLarge',
        message: 'Request body is too large',
        requestId: 'req-test',
      });
    });

    it('maps Cosmos not-found errors to a generic 404', () => {
      handle({ code: 404, message: 'Entity with id user-1 not found in account prod-account' });

      expect(mockResponse.status).toHaveBeenCalledWith(404);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'NotFound',
        message: 'Resource not found',
        requestId: 'req-test',
      });
    });

    it('maps plain domain not-found errors to 404', () => {
      handle(new Error('Link not found'));

      expect(mockResponse.status).toHaveBeenCalledWith(404);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'NotFound',
        message: 'Link not found',
        requestId: 'req-test',
      });
    });

    it('generates a request id when the response has none', () => {
      mockResponse.locals = {};

      handle(createError(400, 'Bad request'));

      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: expect.any(String) })
      );
      expect(mockResponse.setHeader).toHaveBeenCalledWith('X-Request-Id', expect.any(String));
    });
  });

  describe('not_found_handler', () => {
    it('passes a 404 http error to the global handler', () => {
      not_found_handler(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledWith(
        expect.objectContaining({ status: 404, message: 'Route not found' })
      );
    });
  });

  describe('catch_async', () => {
    it('should call next with the error if the async function rejects', async () => {
      const error = new Error('Async Failure');
      const mockAsyncFn = jest.fn().mockRejectedValue(error);
      const wrappedFn = catch_async(mockAsyncFn);

      await wrappedFn(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).toHaveBeenCalledWith(error);
    });

    it('should resolve normally if the async function succeeds', async () => {
      const mockAsyncFn = jest.fn().mockResolvedValue('success');
      const wrappedFn = catch_async(mockAsyncFn);

      await wrappedFn(mockRequest as Request, mockResponse as Response, nextFunction);

      expect(nextFunction).not.toHaveBeenCalled();
    });
  });
});
