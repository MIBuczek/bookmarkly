import { LinkModel } from '../link.model';
import { Container } from '@azure/cosmos';

describe('LinkModel', () => {
  let mockContainer: jest.Mocked<Container>;
  let linkModel: LinkModel;

  beforeEach(() => {
    mockContainer = {
      items: {
        create: jest.fn(),
        query: jest.fn().mockReturnThis(),
        fetchAll: jest.fn(),
      },
      item: jest.fn().mockReturnThis(),
      read: jest.fn(),
      replace: jest.fn(),
      delete: jest.fn(),
    } as any;

    linkModel = new LinkModel(mockContainer);
  });

  describe('create', () => {
    it('should throw error if URL is invalid', async () => {
      const invalidData = { userPhone: '+1234567890', url: 'not-a-url' } as any;
      await expect(linkModel.create(invalidData)).rejects.toThrow(/valid URL/);
    });

    it('should throw error if userPhone is missing', async () => {
      await expect(
        linkModel.create({ url: 'https://jestjs.io', title: 'Jest' } as any)
      ).rejects.toThrow('Valid user phone is required');
    });

    it('should throw error if title is too long', async () => {
      await expect(
        linkModel.create({
          userPhone: '+1234567890',
          url: 'https://jestjs.io',
          title: 'x'.repeat(201),
        } as any)
      ).rejects.toThrow('Title is too long');
    });

    it('should successfully create a link with defaults', async () => {
      const validData = {
        userPhone: '+1234567890',
        url: 'https://jestjs.io',
        title: 'Jest',
      } as any;

      (mockContainer.items.create as jest.Mock).mockResolvedValue({
        resource: { id: '1', ...validData },
      });

      await linkModel.create(validData);

      expect(mockContainer.items.create).toHaveBeenCalledWith(
        expect.objectContaining({
          image: '[N/A]',
          logo: '[N/A]',
          createdAt: expect.any(String),
        })
      );
    });
  });

  describe('findAllByUser', () => {
    it('queries one page inside the user partition with the default page size', async () => {
      const phone = '+1234567890';
      const mockLinks = [{ id: '1', title: 'Link' }];

      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchNext: jest
          .fn()
          .mockResolvedValue({ resources: mockLinks, continuationToken: undefined }),
      });

      const result = await linkModel.findAllByUser(phone);

      expect(mockContainer.items.query).toHaveBeenCalledWith(
        expect.objectContaining({
          parameters: expect.arrayContaining([{ name: '@phone', value: phone }]),
        }),
        { partitionKey: phone, maxItemCount: 20 }
      );
      expect(result).toEqual({ links: mockLinks, continuationToken: null });
    });

    it('forwards the limit and continuation token and returns the next token', async () => {
      const phone = '+1234567890';
      const fetchNext = jest
        .fn()
        .mockResolvedValue({ resources: [{ id: '2' }], continuationToken: 'next-page' });

      (mockContainer.items.query as jest.Mock).mockReturnValue({ fetchNext });

      const result = await linkModel.findAllByUser(phone, {
        limit: 5,
        continuationToken: 'page-1',
      });

      expect(mockContainer.items.query).toHaveBeenCalledWith(expect.anything(), {
        partitionKey: phone,
        maxItemCount: 5,
        continuationToken: 'page-1',
      });
      expect(fetchNext).toHaveBeenCalled();
      expect(result).toEqual({ links: [{ id: '2' }], continuationToken: 'next-page' });
    });
  });

  describe('delete', () => {
    it('should delete the item using ID and partition key', async () => {
      const deleteMock = jest.fn().mockResolvedValue({});
      (mockContainer.item as jest.Mock).mockReturnValue({ delete: deleteMock });

      await expect(linkModel.delete('link-1', '+1234567890')).resolves.toBe(true);
      expect(mockContainer.item).toHaveBeenCalledWith('link-1', '+1234567890');
      expect(deleteMock).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should throw error if link to update is not found', async () => {
      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: null }),
      });

      await expect(linkModel.update('id', 'phone', {})).rejects.toMatchObject({
        status: 404,
        message: 'Link not found',
      });
    });

    it('should reject an invalid URL on update', async () => {
      await expect(linkModel.update('1', 'phone', { url: 'not-a-url' })).rejects.toMatchObject({
        name: 'ValidationError',
        status: 400,
      });
    });

    it('should reject an oversized title on update', async () => {
      await expect(
        linkModel.update('1', 'phone', { title: 'x'.repeat(201) })
      ).rejects.toMatchObject({
        name: 'ValidationError',
        status: 400,
      });
    });

    it('should reject server-owned fields on update', async () => {
      await expect(
        linkModel.update('1', 'phone', { id: 'client-id' } as any)
      ).rejects.toMatchObject({
        name: 'ValidationError',
        status: 400,
      });
    });

    it('replaces the item with an IfMatch guard on the ETag it read', async () => {
      const existing = { id: '1', userPhone: 'phone', title: 'Old', _etag: 'etag-1' };
      const updateData = { title: 'New' };
      const replace = jest.fn().mockResolvedValue({ resource: { ...existing, ...updateData } });

      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: existing }),
        replace,
      });

      await linkModel.update('1', 'phone', updateData);

      expect(mockContainer.item).toHaveBeenCalledWith('1', 'phone');
      expect(replace).toHaveBeenCalledWith(expect.objectContaining({ title: 'New' }), {
        accessCondition: { type: 'IfMatch', condition: 'etag-1' },
      });
    });

    it('replaces without a guard when the read did not return an ETag', async () => {
      const existing = { id: '1', userPhone: 'phone', title: 'Old' };
      const replace = jest.fn().mockResolvedValue({ resource: existing });

      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: existing }),
        replace,
      });

      await linkModel.update('1', 'phone', { title: 'New' });

      expect(replace).toHaveBeenCalledWith(expect.objectContaining({ title: 'New' }), undefined);
    });

    it('maps a stale ETag (412) to a 409 conflict', async () => {
      const existing = { id: '1', userPhone: 'phone', title: 'Old', _etag: 'etag-1' };

      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: existing }),
        replace: jest.fn().mockRejectedValue({ code: 412, statusCode: 412 }),
      });

      await expect(linkModel.update('1', 'phone', { title: 'New' })).rejects.toMatchObject({
        status: 409,
        message: 'Link changed since it was read. Reload it and retry.',
      });
    });

    it('rethrows replace errors that are not precondition failures', async () => {
      const existing = { id: '1', userPhone: 'phone', title: 'Old', _etag: 'etag-1' };
      const failure = new Error('service unavailable');

      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: existing }),
        replace: jest.fn().mockRejectedValue(failure),
      });

      await expect(linkModel.update('1', 'phone', { title: 'New' })).rejects.toBe(failure);
    });
  });
});
