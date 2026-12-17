import { user_settings } from '../user';
import userModel from 'models/user.model';
import { Response } from 'express';

// Mock the user model
jest.mock('models/user.model');

describe('User Controller', () => {
  let mockRequest: any;
  let mockResponse: any;

  beforeEach(() => {
    jest.clearAllMocks();
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    } as unknown as Response;
  });

  describe('user_settings', () => {
    it('should throw 401 if phone is missing from JWT', async () => {
      mockRequest = { jwt_encoded: {}, body: { settings: {} } };
      await expect(user_settings(mockRequest, mockResponse)).rejects.toThrow('Unauthorized');
    });

    it('should throw 400 if settings are missing from body', async () => {
      mockRequest = { jwt_encoded: { phone: '+1234567890' }, body: {} };
      await expect(user_settings(mockRequest, mockResponse)).rejects.toThrow(
        'Settings is required'
      );
    });

    it('should throw 404 if user is not found in database', async () => {
      const phone = '+1234567890';
      mockRequest = {
        jwt_encoded: { phone },
        body: { settings: { appearance: 'dark' } },
      };

      (userModel.findByPhone as jest.Mock).mockResolvedValue(null);

      await expect(user_settings(mockRequest, mockResponse)).rejects.toThrow('User not found');
    });

    it('should update and return settings successfully', async () => {
      const phone = '+1234567890';
      const newSettings = { appearance: 'dark', language: 'en' };
      mockRequest = {
        jwt_encoded: { phone },
        body: { settings: newSettings },
      };

      const mockUser = { id: 'user123', phone, settings: {} };
      const updatedUser = { ...mockUser, settings: newSettings };

      (userModel.findByPhone as jest.Mock).mockResolvedValue(mockUser);
      (userModel.update_settings as jest.Mock).mockResolvedValue(updatedUser);

      await user_settings(mockRequest, mockResponse);

      expect(userModel.findByPhone).toHaveBeenCalledWith(phone);
      expect(userModel.update_settings).toHaveBeenCalledWith('user123', phone, newSettings);
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        message: 'User settings updated successfully',
        settings: newSettings,
      });
    });
  });
});
