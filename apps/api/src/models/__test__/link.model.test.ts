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
    it('should query with the correct partition key', async () => {
      const phone = '+1234567890';
      const mockLinks = [{ id: '1', title: 'Link' }];

      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: mockLinks }),
      });

      const result = await linkModel.findAllByUser(phone);

      expect(mockContainer.items.query).toHaveBeenCalledWith(
        expect.objectContaining({
          parameters: expect.arrayContaining([{ name: '@phone', value: phone }]),
        }),
        { partitionKey: phone } // Ensuring partitionKey optimization
      );
      expect(result).toEqual(mockLinks);
    });
  });

  describe('update', () => {
    it('should throw error if link to update is not found', async () => {
      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: null }),
      });

      await expect(linkModel.update('id', 'phone', {})).rejects.toThrow('Link not found');
    });

    it('should replace the item using ID and partition key', async () => {
      const existing = { id: '1', userPhone: 'phone', title: 'Old' };
      const updateData = { title: 'New' };

      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: existing }),
        replace: jest.fn().mockResolvedValue({ resource: { ...existing, ...updateData } }),
      });

      await linkModel.update('1', 'phone', updateData);

      expect(mockContainer.item).toHaveBeenCalledWith('1', 'phone');
    });
  });
});
