import { verify_jwt } from '../verify-jwt';
import { NextFunction, Response } from 'express';
import { verify } from 'jsonwebtoken';

// Mock jsonwebtoken verify
jest.mock('jsonwebtoken', () => ({
  verify: jest.fn(),
}));

describe('Verify JWT Middleware', () => {
  let mockRequest: any;
  let mockResponse: any;
  let nextFunction: NextFunction = jest.fn();
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, JWT_SECRET: 'test-secret' };
    mockRequest = {
      headers: {},
    };
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should return 401 if Authorization header is missing', () => {
    verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({ message: 'Authentication required' });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should return 401 if Authorization header does not start with Bearer', () => {
    mockRequest.headers.authorization = 'Basic basic-token';

    verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should throw an error if JWT_SECRET is not defined', () => {
    delete process.env.JWT_SECRET;
    mockRequest.headers.authorization = 'Bearer valid-token';

    expect(() => {
      verify_jwt(mockRequest, mockResponse as Response, nextFunction);
    }).toThrow('JWT_SECRET is not defined');
  });

  it('should return 401 if token is invalid or expired', () => {
    mockRequest.headers.authorization = 'Bearer invalid-token';
    (verify as jest.Mock).mockImplementation(() => {
      throw new Error('invalid token');
    });

    verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({ message: 'Invalid or expired token' });
  });

  it('should call next and attach decoded token to request if valid', () => {
    const mockPayload = { phone: '+1234567890', version: 1 };
    mockRequest.headers.authorization = 'Bearer valid-token';
    (verify as jest.Mock).mockReturnValue(mockPayload);

    verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(verify).toHaveBeenCalledWith('valid-token', 'test-secret');
    expect(mockRequest.jwt_encoded).toEqual(mockPayload);
    expect(nextFunction).toHaveBeenCalled();
  });
});
