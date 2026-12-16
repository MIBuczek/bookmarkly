import { create_link, delete_link, get_links, metadata_generator, update_link } from '../links';
import linkModel from 'models/link.model';
import url_metadata from 'url-metadata';
import { Response } from 'express';

// Mock the link model and URL metadata fetcher
jest.mock('models/link.model');
jest.mock('url-metadata');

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

  describe('metadata_generator', () => {
    it('returns the modeled metadata for a URL', async () => {
      const inputUrl = 'https://example.com/article';
      mockRequest = { body: { url: inputUrl } };
      (url_metadata as unknown as jest.Mock).mockResolvedValue({
        url: inputUrl,
        title: 'Example article',
        description: 'A description',
        author: 'Author',
        image: 'https://example.com/image.png',
        keywords: 'one, two',
      });

      await metadata_generator(mockRequest, mockResponse);

      expect(url_metadata).toHaveBeenCalledWith(inputUrl);
      expect(mockResponse.status).toHaveBeenCalledWith(201);
      expect(mockResponse.json).toHaveBeenCalledWith({
        data: expect.objectContaining({
          url: inputUrl,
          title: 'Example article',
          keywords: ['one', 'two'],
        }),
      });
    });
  });

  describe('create_link', () => {
    it('should throw 401 if user phone is missing from JWT', async () => {
      mockRequest = { jwt_encoded: {}, body: { link: { url: 'https://test.com' } } };

      await expect(create_link(mockRequest, mockResponse)).rejects.toThrow('Unauthorized');
    });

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
    it('should throw 401 if user phone is missing from JWT', async () => {
      mockRequest = { jwt_encoded: {}, params: { id: 'link123' }, body: { link: {} } };

      await expect(update_link(mockRequest, mockResponse)).rejects.toThrow('Unauthorized');
    });

    it('should throw 400 if link ID is missing', async () => {
      mockRequest = {
        jwt_encoded: { phone: '+1234567890' },
        params: {},
        body: { link: {} },
      };

      await expect(update_link(mockRequest, mockResponse)).rejects.toThrow('ID is required');
    });

    it('should throw 404 if link data is missing', async () => {
      mockRequest = {
        jwt_encoded: { phone: '+1234567890' },
        params: { id: 'link123' },
        body: {},
      };

      await expect(update_link(mockRequest, mockResponse)).rejects.toThrow('Link is required');
    });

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
      expect(mockResponse.json).toHaveBeenCalledWith({
        message: 'Link updated successfully',
        data: { id, ...updateData },
      });
    });
  });

  describe('delete_link', () => {
    it('should throw 401 if user phone is missing from JWT', async () => {
      mockRequest = { jwt_encoded: {}, params: { id: 'link123' } };

      await expect(delete_link(mockRequest, mockResponse)).rejects.toThrow('Unauthorized');
    });

    it('should throw 400 if link ID is missing', async () => {
      mockRequest = { jwt_encoded: { phone: '+1234567890' }, params: {} };

      await expect(delete_link(mockRequest, mockResponse)).rejects.toThrow('Link ID is required');
    });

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
