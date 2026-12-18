import { sign_up, sing_in, verify_code, verify_session } from '../auth';
import userModel from 'models/user.model';
import otpModel from 'models/otp.model';
import { sendSMS } from 'config/twilio';
import { hashOTP } from 'utils/otp';
import { Response } from 'express';
import { resetRateLimits } from 'middleware/rate-limit';

// Mock dependencies
jest.mock('models/user.model');
jest.mock('models/otp.model');
jest.mock('config/twilio');
jest.mock('utils/auth-helpers', () => ({
  ...jest.requireActual('utils/auth-helpers'),
  generateToken: jest.fn(() => 'mocked-jwt-token'),
  verifyToken: jest.fn(),
}));

describe('Auth Controller', () => {
  let mockRequest: any;
  let mockResponse: any;

  beforeEach(() => {
    jest.clearAllMocks();
    resetRateLimits();
    (sendSMS as jest.Mock).mockResolvedValue(undefined);
    (userModel.delete as jest.Mock).mockResolvedValue(undefined);
    (otpModel.delete as jest.Mock).mockResolvedValue(undefined);
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
    } as unknown as Response;
  });

  describe('sign_up', () => {
    beforeEach(() => {
      (sendSMS as jest.Mock).mockResolvedValue(undefined);
      (userModel.delete as jest.Mock).mockResolvedValue(undefined);
      (otpModel.delete as jest.Mock).mockResolvedValue(undefined);
    });

    it('should return 400 if phone number is missing', async () => {
      mockRequest = { body: { name: 'Test User' } };
      await expect(sign_up(mockRequest, mockResponse)).rejects.toThrow(
        'Phone number and user details are required'
      );
    });

    it('should return 400 if phone number format is invalid', async () => {
      mockRequest = { body: { user: { phone: '12345', name: 'Test' } } };

      await expect(sign_up(mockRequest, mockResponse)).rejects.toThrow(
        'Invalid phone number format. Use E.164 format (e.g., +1234567890)'
      );
      expect(userModel.createIfAbsent).not.toHaveBeenCalled();
    });

    it('should create a user, send an OTP, and return 201', async () => {
      const userData = { phone: '+1234567890', name: 'New User' };
      mockRequest = { body: { user: userData } };

      (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
        user: { id: userData.phone, ...userData },
        created: true,
      });
      (otpModel.upsert as jest.Mock).mockResolvedValue({ id: 'otp1', otp: '123456' });

      await sign_up(mockRequest, mockResponse);

      expect(userModel.createIfAbsent).toHaveBeenCalledWith(userData);
      expect(sendSMS).toHaveBeenCalledWith(userData.phone, expect.stringContaining('123456'));
      expect(mockResponse.status).toHaveBeenCalledWith(201);
      expect(mockResponse.json).toHaveBeenCalledWith({
        message: 'Registration request accepted. OTP sent successfully to your phone',
        userId: userData.phone,
      });
    });

    it('should resend an OTP for an existing or concurrently created user without returning 409', async () => {
      const userData = { phone: '+1234567890', name: 'Existing User' };
      mockRequest = { body: { user: userData } };

      (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
        user: { id: 'existing-id', ...userData },
        created: false,
      });
      (otpModel.upsert as jest.Mock).mockResolvedValue({ id: 'otp1', otp: '654321' });

      await sign_up(mockRequest, mockResponse);

      expect(sendSMS).toHaveBeenCalledWith(userData.phone, expect.stringContaining('654321'));
      expect(userModel.delete).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(201);
      expect(mockResponse.json).toHaveBeenCalledWith({
        message: 'Registration request accepted. OTP sent successfully to your phone',
        userId: 'existing-id',
      });
    });

    it('should delete a newly created user if OTP generation fails', async () => {
      const userData = { phone: '+1234567890', name: 'New User' };
      mockRequest = { body: { user: userData } };

      (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
        user: { id: userData.phone, ...userData },
        created: true,
      });
      (otpModel.upsert as jest.Mock).mockResolvedValue(null);

      await expect(sign_up(mockRequest, mockResponse)).rejects.toThrow('Error generating OTP');
      expect(userModel.delete).toHaveBeenCalledWith(userData.phone, userData.phone);
    });

    it('should delete a newly created user and OTP if SMS delivery fails', async () => {
      const userData = { phone: '+1234567890', name: 'New User' };
      mockRequest = { body: { user: userData } };

      (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
        user: { id: userData.phone, ...userData },
        created: true,
      });
      (otpModel.upsert as jest.Mock).mockResolvedValue({ id: 'otp1', otp: '123456' });
      (sendSMS as jest.Mock).mockRejectedValue(new Error('SMS failed'));

      await expect(sign_up(mockRequest, mockResponse)).rejects.toThrow('SMS failed');
      expect(otpModel.delete).toHaveBeenCalledWith('otp1', userData.phone);
      expect(userModel.delete).toHaveBeenCalledWith(userData.phone, userData.phone);
    });

    it('should not delete an existing user when OTP generation fails', async () => {
      const userData = { phone: '+1234567890', name: 'Existing User' };
      mockRequest = { body: { user: userData } };

      (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
        user: { id: 'existing-id', ...userData },
        created: false,
      });
      (otpModel.upsert as jest.Mock).mockResolvedValue(null);

      await expect(sign_up(mockRequest, mockResponse)).rejects.toThrow('Error generating OTP');
      expect(userModel.delete).not.toHaveBeenCalled();
    });

    it('should keep the original failure when compensation cleanup fails', async () => {
      const userData = { phone: '+1234567890', name: 'New User' };
      mockRequest = { body: { user: userData } };

      (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
        user: { id: userData.phone, ...userData },
        created: true,
      });
      (otpModel.upsert as jest.Mock).mockResolvedValue(null);
      (userModel.delete as jest.Mock).mockRejectedValue(new Error('Cleanup failed'));

      await expect(sign_up(mockRequest, mockResponse)).rejects.toThrow('Error generating OTP');
    });
  });

  describe('sing_in', () => {
    it('should return 400 if phone number is missing', async () => {
      mockRequest = { body: {} };
      await expect(sing_in(mockRequest, mockResponse)).rejects.toThrow('Phone number is required');
    });

    it('should return 400 if phone number format is invalid', async () => {
      mockRequest = { body: { phone: '12345' } };
      await expect(sing_in(mockRequest, mockResponse)).rejects.toThrow(
        /Invalid phone number format/
      );
    });

    it('should return a generic response without sending an OTP when the user does not exist', async () => {
      mockRequest = { body: { phone: '+1234567890' } };
      (userModel.findByPhone as jest.Mock).mockResolvedValue(null);

      await sing_in(mockRequest, mockResponse);

      expect(otpModel.upsert).not.toHaveBeenCalled();
      expect(sendSMS).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        message: 'If this phone number is registered, a verification code has been sent.',
        phone: '+1234567890',
      });
    });

    it('should send OTP and return 200 on successful sign-in', async () => {
      const phone = '+1234567890';
      mockRequest = { body: { phone } };

      (userModel.findByPhone as jest.Mock).mockResolvedValue({ id: 'user123', phone });
      (otpModel.upsert as jest.Mock).mockResolvedValue({ otp: '654321' });

      await sing_in(mockRequest, mockResponse);

      expect(otpModel.upsert).toHaveBeenCalledWith(phone);
      expect(sendSMS).toHaveBeenCalledWith(phone, expect.stringContaining('654321'));
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        message: 'If this phone number is registered, a verification code has been sent.',
        phone: phone,
      });
    });

    it('should return 500 if OTP generation fails', async () => {
      const phone = '+1234567890';
      mockRequest = { body: { phone } };

      (userModel.findByPhone as jest.Mock).mockResolvedValue({ id: 'user123', phone });
      (otpModel.upsert as jest.Mock).mockResolvedValue(null); // Simulate failure

      await expect(sing_in(mockRequest, mockResponse)).rejects.toThrow('Error generating OTP');
    });
  });

  describe('verify_code', () => {
    it('should return 400 if phone or OTP is missing', async () => {
      mockRequest = { body: { phone: '+1234567890' } };

      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow(
        'Phone number and OTP are required'
      );
    });

    it('should return 400 if phone number format is invalid', async () => {
      mockRequest = { body: { phone: '12345', otp: '123456' } };

      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow(
        'Invalid phone number format'
      );
    });

    it('should delete the OTP and reject after too many attempts', async () => {
      const phone = '+1234567890';
      mockRequest = { body: { phone, otp: '123456' } };
      const otpRecord = { id: 'otp1', phone, otpHash: hashOTP('123456'), attempts: 3 };

      (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue(otpRecord);

      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow(
        'Maximum verification attempts exceeded. Please request a new OTP.'
      );
      expect(otpModel.delete).toHaveBeenCalledWith('otp1', phone);
    });

    it('should return 404 if the user no longer exists after OTP verification', async () => {
      const phone = '+1234567890';
      mockRequest = { body: { phone, otp: '123456' } };

      (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue({
        id: 'otp1',
        phone,
        otpHash: hashOTP('123456'),
        attempts: 0,
      });
      (userModel.findByPhone as jest.Mock).mockResolvedValue(null);

      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow('User not found');
      expect(otpModel.delete).toHaveBeenCalledWith('otp1', phone);
    });

    it('should return 401 if no active OTP is found', async () => {
      mockRequest = { body: { phone: '+1234567890', otp: '111111' } };
      (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue(null);

      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow('No active OTP found');
    });

    it('should reject an old code after a new OTP is requested', async () => {
      const phone = '+1234567890';
      mockRequest = { body: { phone, otp: '111111' } };
      (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue({
        id: 'otp2',
        phone,
        otpHash: hashOTP('222222'),
        attempts: 0,
      });

      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow(/Invalid OTP/);
      expect(otpModel.update).toHaveBeenCalledWith(
        'otp2',
        phone,
        expect.objectContaining({ attempts: 1 })
      );
    });

    it('should reject an expired OTP', async () => {
      mockRequest = { body: { phone: '+1234567890', otp: '123456' } };
      (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue(undefined);

      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow('No active OTP found');
    });

    it('should not allow a consumed OTP to be reused', async () => {
      const phone = '+1234567890';
      mockRequest = { body: { phone, otp: '123456' } };
      (otpModel.findActiveByPhone as jest.Mock)
        .mockResolvedValueOnce({
          id: 'otp1',
          phone,
          otpHash: hashOTP('123456'),
          attempts: 0,
        })
        .mockResolvedValueOnce(undefined);
      (userModel.findByPhone as jest.Mock).mockResolvedValue({ id: 'user123', phone });

      await verify_code(mockRequest, mockResponse);
      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow('No active OTP found');
    });

    it('should increment attempts and throw 401 if OTP is incorrect', async () => {
      const phone = '+1234567890';
      mockRequest = { body: { phone, otp: 'wrong' } };
      const mockOtpRecord = { id: 'otp1', phone, otpHash: hashOTP('correct'), attempts: 0 };

      (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue(mockOtpRecord);

      await expect(verify_code(mockRequest, mockResponse)).rejects.toThrow(/Invalid OTP/);
      expect(otpModel.update).toHaveBeenCalledWith(
        'otp1',
        phone,
        expect.objectContaining({ attempts: 1 })
      );
    });

    it('should return token on correct OTP', async () => {
      const phone = '+1234567890';
      mockRequest = { body: { phone, otp: '123456' } };
      (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue({
        id: 'otp1',
        phone,
        otpHash: hashOTP('123456'),
        attempts: 0,
      });
      (userModel.findByPhone as jest.Mock).mockResolvedValue({ id: 'user123', phone });

      await verify_code(mockRequest, mockResponse);

      expect(otpModel.delete).toHaveBeenCalledWith('otp1', phone);
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          token: 'mocked-jwt-token',
        })
      );
    });
  });

  describe('verify_session', () => {
    const { generateToken, verifyToken } = require('utils/auth-helpers');

    it('should throw 401 if Authorization header is missing', async () => {
      mockRequest = { headers: {} };
      await expect(verify_session(mockRequest, mockResponse)).rejects.toThrow(
        'Bearer token is required'
      );
    });

    it('should throw 401 if Authorization header does not use Bearer', async () => {
      mockRequest = { headers: { authorization: 'Basic basic-token' } };

      await expect(verify_session(mockRequest, mockResponse)).rejects.toThrow(
        'Bearer token is required'
      );
    });

    it('should return valid: false if token is invalid or expired', async () => {
      mockRequest = { headers: { authorization: 'Bearer invalid-token' } };
      (verifyToken as jest.Mock).mockReturnValue(null);

      await verify_session(mockRequest, mockResponse);

      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        valid: false,
        token: null,
        user: null,
      });
    });

    it('should return valid: false if phone is missing in the decoded token', async () => {
      mockRequest = { headers: { authorization: 'Bearer valid-token' } };
      (verifyToken as jest.Mock).mockReturnValue({ id: '123', version: 0 });

      await verify_session(mockRequest, mockResponse);

      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        valid: false,
        token: null,
        user: null,
      });
    });

    it('should return valid: false if the token has no version claim', async () => {
      mockRequest = { headers: { authorization: 'Bearer legacy-token' } };
      (verifyToken as jest.Mock).mockReturnValue({ phone: '+1234567890' });

      await verify_session(mockRequest, mockResponse);

      expect(userModel.findByPhone).not.toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        valid: false,
        token: null,
        user: null,
      });
    });

    it('should return valid: true and user data on success', async () => {
      const mockUser = {
        id: 'user123',
        phone: '+1234567890',
        name: 'Test User',
        tokenVersion: 0,
      };
      mockRequest = { headers: { authorization: 'Bearer valid-token' } };

      (verifyToken as jest.Mock).mockReturnValue({ phone: '+1234567890', version: 0 });
      (userModel.findByPhone as jest.Mock).mockResolvedValue(mockUser);

      await verify_session(mockRequest, mockResponse);

      expect(userModel.findByPhone).toHaveBeenCalledWith('+1234567890');
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        token: 'mocked-jwt-token',
        valid: true,
        user: mockUser,
      });
    });

    it('should return valid: false when the token version is revoked', async () => {
      mockRequest = { headers: { authorization: 'Bearer revoked-token' } };
      (verifyToken as jest.Mock).mockReturnValue({ phone: '+1234567890', version: 0 });
      (userModel.findByPhone as jest.Mock).mockResolvedValue({
        id: 'user123',
        phone: '+1234567890',
        tokenVersion: 1,
      });

      await verify_session(mockRequest, mockResponse);

      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        valid: false,
        token: null,
        user: null,
      });
      expect(generateToken).not.toHaveBeenCalled();
    });

    it('should throw 404 if user no longer exists in database', async () => {
      mockRequest = { headers: { authorization: 'Bearer valid-token' } };
      (verifyToken as jest.Mock).mockReturnValue({ phone: '+1234567890', version: 0 });
      (userModel.findByPhone as jest.Mock).mockResolvedValue(null);

      await expect(verify_session(mockRequest, mockResponse)).rejects.toThrow(
        'User no longer exists'
      );
    });
  });
});
