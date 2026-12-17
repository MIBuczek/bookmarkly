import { catch_async, global_error_handler } from '../error-handler';
import { NextFunction, Request, Response } from 'express';
import createError from 'http-errors';
import { ValidationError } from 'utils/validation';

describe('Error Handler Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let nextFunction: NextFunction = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockRequest = {};
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
  });

  describe('global_error_handler', () => {
    it('should handle http-errors correctly', () => {
      const error = createError(404, 'User not found');

      global_error_handler(error, mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.status).toHaveBeenCalledWith(404);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'NotFoundError',
        message: 'User not found',
      });
    });

    it('should return the stable validation error shape', () => {
      const error = new ValidationError([{ path: 'link.url', message: 'Invalid URL' }]);

      global_error_handler(error, mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'ValidationError',
        message: 'Invalid request payload',
        details: [{ path: 'link.url', message: 'Invalid URL' }],
      });
    });

    it('should handle standard Error objects as 500 Internal Server Error', () => {
      const error = new Error('Database connection failed');

      global_error_handler(error, mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'InternalServerError',
          message: 'Database connection failed',
        })
      );
    });

    it('should include stack trace in development mode', () => {
      process.env.NODE_ENV = 'development';
      const error = new Error('Debug this');

      global_error_handler(error, mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          stack: expect.any(String),
        })
      );

      // Clean up
      process.env.NODE_ENV = 'test';
    });

    it('should preserve a numeric status from a non-Error object', () => {
      const error = { status: 422, message: 'Unprocessable request' };

      global_error_handler(error, mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.status).toHaveBeenCalledWith(422);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Error',
        message: 'Unprocessable request',
      });
    });

    it('should use 500 when an object status is not numeric', () => {
      const error = { status: '422', message: 'Bad status' };

      global_error_handler(error, mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'Bad status',
      });
    });

    it('should handle null errors as internal server errors', () => {
      global_error_handler(null, mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'Internal Server Error',
      });
    });

    it('should handle unknown error types gracefully', () => {
      const error = 'Something went wrong string';

      global_error_handler(error, mockRequest as Request, mockResponse as Response, nextFunction);

      expect(mockResponse.status).toHaveBeenCalledWith(500);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'InternalServerError',
        message: 'Internal Server Error',
      });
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
