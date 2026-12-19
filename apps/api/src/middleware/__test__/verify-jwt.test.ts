import { verify_jwt } from '../verify-jwt';
import { NextFunction, Response } from 'express';
import { verify } from 'jsonwebtoken';
import userModel from 'models/user.model';

jest.mock('jsonwebtoken', () => ({
  verify: jest.fn(),
}));

jest.mock('models/user.model', () => ({
  __esModule: true,
  default: {
    findByPhone: jest.fn(),
  },
}));

describe('Verify JWT Middleware', () => {
  let mockRequest: any;
  let mockResponse: any;
  let nextFunction: NextFunction;
  const originalEnv = process.env;
  const phone = '+1234567890';
  const currentUser = { id: 'user-1', phone, tokenVersion: 1 };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, JWT_SECRET: 'test-secret' };
    (userModel.findByPhone as jest.Mock).mockResolvedValue(currentUser);
    nextFunction = jest.fn();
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

  it('passes a 401 to the error handler if Authorization header is missing', async () => {
    await verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, message: 'Authentication required' })
    );
    expect(mockResponse.status).not.toHaveBeenCalled();
  });

  it('passes a 401 to the error handler if Authorization header does not start with Bearer', async () => {
    mockRequest.headers.authorization = 'Basic basic-token';

    await verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, message: 'Authentication required' })
    );
  });

  it('should throw an error if JWT_SECRET is missing at module load', () => {
    const originalSecret = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    jest.resetModules();

    expect(() => {
      jest.isolateModules(() => {
        jest.requireActual('../verify-jwt');
      });
    }).toThrow('JWT_SECRET is not defined');

    process.env.JWT_SECRET = originalSecret;
  });

  it('passes a 401 to the error handler if token is invalid or expired', async () => {
    mockRequest.headers.authorization = 'Bearer invalid-token';
    (verify as jest.Mock).mockImplementation(() => {
      throw new Error('invalid token');
    });

    await verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, message: 'Invalid or expired token' })
    );
    expect(userModel.findByPhone).not.toHaveBeenCalled();
  });

  it('should reject a token without a version claim', async () => {
    mockRequest.headers.authorization = 'Bearer no-version-token';
    (verify as jest.Mock).mockReturnValue({ phone, userId: 'user-1' });

    await verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, message: 'Invalid or expired token' })
    );
    expect(userModel.findByPhone).not.toHaveBeenCalled();
  });

  it('should call next and attach decoded token to request if valid', async () => {
    const mockPayload = { phone, userId: 'user-1', version: 1 };
    mockRequest.headers.authorization = 'Bearer valid-token';
    (verify as jest.Mock).mockReturnValue(mockPayload);

    await verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(verify).toHaveBeenCalledWith(
      'valid-token',
      'test-secret',
      expect.objectContaining({
        algorithms: ['HS256'],
        issuer: 'bookmarkly-api',
        audience: 'bookmarkly-app',
      })
    );
    expect(userModel.findByPhone).toHaveBeenCalledWith(phone);
    expect(mockRequest.jwt_encoded).toEqual(mockPayload);
    expect(nextFunction).toHaveBeenCalledWith();
  });

  it('should reject a token whose version no longer matches the user after revocation', async () => {
    mockRequest.headers.authorization = 'Bearer revoked-token';
    (verify as jest.Mock).mockReturnValue({ phone, userId: 'user-1', version: 0 });
    (userModel.findByPhone as jest.Mock).mockResolvedValue({ ...currentUser, tokenVersion: 1 });

    await verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, message: 'Invalid or expired token' })
    );
  });

  it('should reject a token when the user no longer exists', async () => {
    mockRequest.headers.authorization = 'Bearer orphaned-token';
    (verify as jest.Mock).mockReturnValue({ phone, userId: 'user-1', version: 1 });
    (userModel.findByPhone as jest.Mock).mockResolvedValue(null);

    await verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, message: 'Invalid or expired token' })
    );
  });

  it('should pass 503 to the error handler if the user lookup fails', async () => {
    mockRequest.headers.authorization = 'Bearer valid-token';
    (verify as jest.Mock).mockReturnValue({ phone, userId: 'user-1', version: 1 });
    (userModel.findByPhone as jest.Mock).mockRejectedValue(new Error('Cosmos unavailable'));

    await verify_jwt(mockRequest, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 503,
        message: 'Authentication temporarily unavailable',
      })
    );
  });
});
