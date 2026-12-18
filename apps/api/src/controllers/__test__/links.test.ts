import { create_link, delete_link, get_links, metadata_generator, update_link } from '../links';
import linkModel from 'models/link.model';
import url_metadata from 'url-metadata';
import { Response } from 'express';
import { MetadataRequestError, resolveMetadataUrl } from 'utils/metadata-url';

// Mock the link model and URL metadata fetcher
jest.mock('models/link.model');
jest.mock('url-metadata', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('utils/metadata-url', () => {
  const actual = jest.requireActual('utils/metadata-url');
  return { ...actual, resolveMetadataUrl: jest.fn() };
});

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

    it('should return one page of links with the default page size', async () => {
      const phone = '+1234567890';
      const mockLinks = [{ id: '1', title: 'Test Link', userPhone: phone }];
      mockRequest = { jwt_encoded: { phone }, query: {} };

      (linkModel.findAllByUser as jest.Mock).mockResolvedValue({
        links: mockLinks,
        continuationToken: null,
      });

      await get_links(mockRequest, mockResponse);

      expect(linkModel.findAllByUser).toHaveBeenCalledWith(phone, {
        limit: 20,
        continuationToken: undefined,
      });
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        count: 1,
        links: mockLinks,
        continuationToken: null,
      });
    });

    it('should forward the page size and continuation token', async () => {
      const phone = '+1234567890';
      mockRequest = { jwt_encoded: { phone }, query: { limit: '5', continuationToken: 'page-1' } };

      (linkModel.findAllByUser as jest.Mock).mockResolvedValue({
        links: [],
        continuationToken: 'page-2',
      });

      await get_links(mockRequest, mockResponse);

      expect(linkModel.findAllByUser).toHaveBeenCalledWith(phone, {
        limit: 5,
        continuationToken: 'page-1',
      });
      expect(mockResponse.json).toHaveBeenCalledWith({
        count: 0,
        links: [],
        continuationToken: 'page-2',
      });
    });
  });

  describe('metadata_generator', () => {
    const inputUrl = 'https://example.com/article';

    beforeEach(() => {
      (resolveMetadataUrl as jest.Mock).mockResolvedValue(new URL(inputUrl));
    });

    it('returns the modeled metadata for a public URL', async () => {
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

      expect(resolveMetadataUrl).toHaveBeenCalledWith(inputUrl);
      expect(url_metadata).toHaveBeenCalledWith(
        inputUrl,
        expect.objectContaining({
          timeout: 5000,
          maxRedirects: 3,
          size: 512 * 1024,
          requestFilteringAgentOptions: {
            allowPrivateIPAddress: false,
            allowMetaIPAddress: false,
          },
        })
      );
      expect(mockResponse.status).toHaveBeenCalledWith(201);
      expect(mockResponse.json).toHaveBeenCalledWith({
        data: expect.objectContaining({
          url: inputUrl,
          title: 'Example article',
          keywords: ['one', 'two'],
        }),
      });
    });

    it('returns 400 for a blocked URL', async () => {
      mockRequest = { body: { url: 'http://169.254.169.254/latest/meta-data' } };
      (resolveMetadataUrl as jest.Mock).mockRejectedValue(
        new MetadataRequestError('URL resolves to a blocked address', 400)
      );

      await expect(metadata_generator(mockRequest, mockResponse)).rejects.toMatchObject({
        status: 400,
        message: 'URL resolves to a blocked address',
      });
      expect(url_metadata).not.toHaveBeenCalled();
    });

    it('returns 400 when the fetch agent blocks a redirect target', async () => {
      mockRequest = { body: { url: inputUrl } };
      (url_metadata as unknown as jest.Mock).mockRejectedValue(
        new Error(
          'DNS lookup 127.0.0.1(family:4) is not allowed. Because, It is private IP address.'
        )
      );

      await expect(metadata_generator(mockRequest, mockResponse)).rejects.toMatchObject({
        status: 400,
        message: 'URL resolves to a blocked address',
      });
    });

    it('returns 502 when the upstream redirect limit is exceeded', async () => {
      mockRequest = { body: { url: inputUrl } };
      (url_metadata as unknown as jest.Mock).mockRejectedValue({
        message: 'too many redirects',
        unfollowedRedirect: true,
      });

      await expect(metadata_generator(mockRequest, mockResponse)).rejects.toMatchObject({
        status: 502,
        message: 'Too many redirects',
      });
    });

    it('returns 504 when the upstream fetch times out', async () => {
      mockRequest = { body: { url: inputUrl } };
      (url_metadata as unknown as jest.Mock).mockRejectedValue(
        Object.assign(new Error('request timeout'), { type: 'request-timeout' })
      );

      await expect(metadata_generator(mockRequest, mockResponse)).rejects.toMatchObject({
        status: 504,
        message: 'Metadata fetch timed out',
      });
    });

    it('returns 502 without leaking upstream error details', async () => {
      mockRequest = { body: { url: inputUrl } };
      (url_metadata as unknown as jest.Mock).mockRejectedValue(
        new Error('upstream host and secret details')
      );

      await expect(metadata_generator(mockRequest, mockResponse)).rejects.toMatchObject({
        status: 502,
        message: 'Unable to fetch metadata',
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

    it('should throw 400 if link data is missing', async () => {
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

    it('should throw 400 if link data is missing', async () => {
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
