import { NextFunction, Request, Response } from 'express';
import { get_request_id, REQUEST_ID_HEADER, request_id } from '../request-id';

describe('request id middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let nextFunction: NextFunction;

  beforeEach(() => {
    nextFunction = jest.fn();
    mockRequest = { header: jest.fn() };
    mockResponse = { locals: {}, setHeader: jest.fn() };
  });

  it('reuses a valid incoming request id', () => {
    (mockRequest.header as jest.Mock).mockReturnValue('req-123');

    request_id(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(mockResponse.locals?.requestId).toBe('req-123');
    expect(mockResponse.setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, 'req-123');
    expect(nextFunction).toHaveBeenCalled();
  });

  it('generates a request id when the incoming value is missing or invalid', () => {
    (mockRequest.header as jest.Mock).mockReturnValue('bad value with spaces');

    request_id(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(mockResponse.locals?.requestId).toEqual(expect.any(String));
    expect(mockResponse.locals?.requestId).not.toBe('bad value with spaces');
  });

  it('returns the existing request id without replacing it', () => {
    mockResponse.locals = { requestId: 'existing-id' };

    expect(get_request_id(mockResponse as Response)).toBe('existing-id');
    expect(mockResponse.setHeader).not.toHaveBeenCalled();
  });

  it('generates and stores a request id when one is missing', () => {
    const requestId = get_request_id(mockResponse as Response);

    expect(requestId).toEqual(expect.any(String));
    expect(mockResponse.locals?.requestId).toBe(requestId);
    expect(mockResponse.setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, requestId);
  });
});
