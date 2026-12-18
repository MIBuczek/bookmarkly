import { Container } from '@azure/cosmos';
import userModelDefault from '../user.model';

describe('UserModel', () => {
  let mockContainer: jest.Mocked<Container>;
  let userModel: any;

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
    } as any;

    // Re-instantiate the class for testing using the mock container
    const UserModelClass = (userModelDefault as any).constructor;
    userModel = new UserModelClass(mockContainer);
  });

  describe('create', () => {
    it('should throw error for invalid phone format', async () => {
      const invalidUser = { phone: '-12345', email: 'test@test.com' } as any;
      await expect(userModel.create(invalidUser)).rejects.toThrow('Invalid phone number format');
    });

    it('should throw error for invalid email format', async () => {
      const invalidUser = { phone: '+1234567890', email: 'wrong-email' } as any;
      await expect(userModel.create(invalidUser)).rejects.toThrow('Invalid email format');
    });

    it('should successfully create a user with default settings', async () => {
      const validUserData = {
        phone: '+1234567890',
        email: 'test@example.com',
        name: 'John Doe',
        settings: { appearance: 'light' },
      } as any;

      (mockContainer.items.create as jest.Mock).mockResolvedValue({
        resource: { id: validUserData.phone, ...validUserData },
      });

      const result = await userModel.create(validUserData);

      expect(mockContainer.items.create).toHaveBeenCalledWith(
        expect.objectContaining({
          id: validUserData.phone,
          tokenVersion: 0,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        })
      );
      expect(result?.id).toBe(validUserData.phone);
    });
  });

  describe('createIfAbsent', () => {
    const validUserData = {
      phone: '+1234567890',
      email: 'test@example.com',
      name: 'John Doe',
      settings: { appearance: 'light' },
    } as any;

    it('returns an existing user without creating another document', async () => {
      const existing = { id: validUserData.phone, ...validUserData };
      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: [existing] }),
      });

      await expect(userModel.createIfAbsent(validUserData)).resolves.toEqual({
        user: existing,
        created: false,
      });
      expect(mockContainer.items.create).not.toHaveBeenCalled();
    });

    it('creates a user when the phone is new', async () => {
      const created = { id: validUserData.phone, ...validUserData };
      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: [] }),
      });
      (mockContainer.items.create as jest.Mock).mockResolvedValue({ resource: created });

      await expect(userModel.createIfAbsent(validUserData)).resolves.toEqual({
        user: created,
        created: true,
      });
      expect(mockContainer.items.create).toHaveBeenCalledWith(
        expect.objectContaining({ id: validUserData.phone })
      );
    });

    it('rethrows non-conflict create failures', async () => {
      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: [] }),
      });
      (mockContainer.items.create as jest.Mock).mockRejectedValue(new Error('Cosmos unavailable'));

      await expect(userModel.createIfAbsent(validUserData)).rejects.toThrow('Cosmos unavailable');
    });

    it('handles a statusCode conflict', async () => {
      const winner = { id: validUserData.phone, ...validUserData };
      (mockContainer.items.query as jest.Mock)
        .mockReturnValueOnce({
          fetchAll: jest.fn().mockResolvedValue({ resources: [] }),
        })
        .mockReturnValueOnce({
          fetchAll: jest.fn().mockResolvedValue({ resources: [winner] }),
        });
      (mockContainer.items.create as jest.Mock).mockRejectedValue({ statusCode: 409 });

      await expect(userModel.createIfAbsent(validUserData)).resolves.toEqual({
        user: winner,
        created: false,
      });
    });

    it('returns the concurrent winner after an atomic create conflict', async () => {
      const winner = { id: validUserData.phone, ...validUserData };
      (mockContainer.items.query as jest.Mock)
        .mockReturnValueOnce({
          fetchAll: jest.fn().mockResolvedValue({ resources: [] }),
        })
        .mockReturnValueOnce({
          fetchAll: jest.fn().mockResolvedValue({ resources: [winner] }),
        });
      (mockContainer.items.create as jest.Mock).mockRejectedValue({ code: 409 });

      await expect(userModel.createIfAbsent(validUserData)).resolves.toEqual({
        user: winner,
        created: false,
      });
    });
  });

  describe('findByPhone', () => {
    it('should use partitionKey for efficient lookups', async () => {
      const phone = '+1234567890';
      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: [{ id: '1', phone }] }),
      });

      await userModel.findByPhone(phone);

      expect(mockContainer.items.query).toHaveBeenCalledWith(expect.any(Object), {
        partitionKey: phone,
      });
    });
  });

  describe('update_settings', () => {
    it('merges settings and replaces the document with an IfMatch guard', async () => {
      const id = 'user123';
      const phone = '+1234567890';
      const existingUser = {
        id,
        phone,
        settings: { appearance: 'light', language: 'en' },
        _etag: 'etag-1',
      };
      const newSettings = { appearance: 'dark' };
      const replace = jest.fn().mockResolvedValue({
        resource: { ...existingUser, settings: { ...existingUser.settings, ...newSettings } },
      });

      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: existingUser }),
        replace,
      });

      const result = await userModel.update_settings(id, phone, newSettings);

      expect(mockContainer.item).toHaveBeenCalledWith(id, phone);
      expect(replace).toHaveBeenCalledWith(
        expect.objectContaining({ settings: { appearance: 'dark', language: 'en' } }),
        { accessCondition: { type: 'IfMatch', condition: 'etag-1' } }
      );
      expect(result?.settings.appearance).toBe('dark');
      expect(result?.settings.language).toBe('en'); // Preserved
    });

    it('maps a stale ETag (412) to a 409 conflict', async () => {
      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({
          resource: { id: 'user123', phone: 'phone', settings: {}, _etag: 'etag-1' },
        }),
        replace: jest.fn().mockRejectedValue({ code: 412 }),
      });

      await expect(
        userModel.update_settings('user123', 'phone', { appearance: 'dark' })
      ).rejects.toMatchObject({
        status: 409,
        message: 'Settings changed since they were read. Reload them and retry.',
      });
    });

    it('should throw if user to update is not found', async () => {
      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: null }),
      });

      await expect(userModel.update_settings('id', 'phone', {})).rejects.toMatchObject({
        status: 404,
        message: 'User not found',
      });
    });
  });

  describe('delete', () => {
    it('deletes the user by id and phone partition key', async () => {
      const deleteMock = jest.fn().mockResolvedValue({});
      (mockContainer.item as jest.Mock).mockReturnValue({ delete: deleteMock });

      await userModel.delete('+1234567890', '+1234567890');

      expect(mockContainer.item).toHaveBeenCalledWith('+1234567890', '+1234567890');
      expect(deleteMock).toHaveBeenCalled();
    });
  });

  describe('revokeTokens', () => {
    it('should increment tokenVersion', async () => {
      const id = 'user123';
      const phone = 'phone';
      const user = { id, phone, tokenVersion: 1 };

      (mockContainer.item as jest.Mock).mockReturnValue({
        read: jest.fn().mockResolvedValue({ resource: user }),
        replace: jest.fn().mockResolvedValue({}),
      });

      await userModel.revokeTokens(id, phone);

      expect(mockContainer.item(id, phone).replace).toHaveBeenCalledWith(
        expect.objectContaining({
          tokenVersion: 2,
        })
      );
    });
  });
});
