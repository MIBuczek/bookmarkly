import { create_link, delete_link, get_links, update_link } from '../links';
import linkModel from 'models/link.model';
import { Response } from 'express';

// Mock the link model
jest.mock('models/link.model');

describe('Links Controller', () => {
  let mockRequest: any;
  let mockResponse: any;

  beforeEach(() => {
    jest.clearAllMocks();
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    } as unknown as Response;
  });

  describe('get_links', () => {
    it('should throw 401 if user phone is missing from JWT', async () => {
      mockRequest = { jwt_encoded: {} };
      await expect(get_links(mockRequest, mockResponse)).rejects.toThrow('Unauthorized');
    });

    it('should return links for the authenticated user', async () => {
      const phone = '+1234567890';
      const mockLinks = [{ id: '1', title: 'Test Link', userPhone: phone }];
      mockRequest = { jwt_encoded: { phone } };

      (linkModel.findAllByUser as jest.Mock).mockResolvedValue(mockLinks);

      await get_links(mockRequest, mockResponse);

      expect(linkModel.findAllByUser).toHaveBeenCalledWith(phone);
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        count: 1,
        links: mockLinks,
      });
    });
  });

  describe('create_link', () => {
    it('should create a new link with userPhone from JWT', async () => {
      const phone = '+1234567890';
      const linkData = { url: 'https://test.com', title: 'Test' };
      mockRequest = {
        jwt_encoded: { phone },
        body: { link: linkData },
      };

      const savedLink = { id: 'link123', ...linkData, userPhone: phone };
      (linkModel.create as jest.Mock).mockResolvedValue(savedLink);

      await create_link(mockRequest, mockResponse);

      expect(linkModel.create).toHaveBeenCalledWith({
        ...linkData,
        userPhone: phone,
      });
      expect(mockResponse.status).toHaveBeenCalledWith(201);
      expect(mockResponse.json).toHaveBeenCalledWith({
        message: 'Link saved successfully',
        data: savedLink,
      });
    });

    it('should throw 404 if link data is missing', async () => {
      mockRequest = { jwt_encoded: { phone: '+1' }, body: {} };
      await expect(create_link(mockRequest, mockResponse)).rejects.toThrow('Link is required');
    });
  });

  describe('update_link', () => {
    it('should update the link successfully', async () => {
      const phone = '+1234567890';
      const id = 'link123';
      const updateData = { title: 'Updated Title' };
      mockRequest = {
        jwt_encoded: { phone },
        params: { id },
        body: { link: updateData },
      };

      (linkModel.update as jest.Mock).mockResolvedValue({ id, ...updateData });

      await update_link(mockRequest, mockResponse);

      expect(linkModel.update).toHaveBeenCalledWith(id, phone, updateData);
      expect(mockResponse.status).toHaveBeenCalledWith(200);
    });
  });

  describe('delete_link', () => {
    it('should delete the link using ID and phone', async () => {
      const phone = '+1234567890';
      const id = 'link123';
      mockRequest = {
        jwt_encoded: { phone },
        params: { id },
      };

      await delete_link(mockRequest, mockResponse);

      expect(linkModel.delete).toHaveBeenCalledWith(id, phone);
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        message: 'Link deleted successfully',
        id: id,
      });
    });
  });
});
