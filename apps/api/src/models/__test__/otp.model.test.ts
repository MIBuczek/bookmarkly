import { Container } from '@azure/cosmos';
// Import the class directly if exported, or mock the singleton if needed.
// Assuming we are testing the class logic with a mock container.
import otpModelDefault from '../otp.model';

describe('OTPModel', () => {
  let mockContainer: jest.Mocked<Container>;
  let otpModel: any; // Using any to access private methods for testing if needed, or just the instance

  beforeEach(() => {
    mockContainer = {
      items: {
        upsert: jest.fn(),
        query: jest.fn().mockReturnThis(),
        fetchAll: jest.fn(),
      },
      item: jest.fn().mockReturnThis(),
      replace: jest.fn(),
      delete: jest.fn(),
    } as any;

    // Since the file exports a singleton, we can re-instantiate for testing with our mock
    const OTPModelClass = (otpModelDefault as any).constructor;
    otpModel = new OTPModelClass(mockContainer);
  });

  describe('upsert', () => {
    it('should generate a 6-digit OTP and upsert it', async () => {
      const phone = '+1234567890';
      (mockContainer.items.upsert as jest.Mock).mockResolvedValue({
        resource: { phone, otp: '123456' },
      });

      const result = await otpModel.upsert(phone);

      expect(mockContainer.items.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          phone,
          otp: expect.stringMatching(/^\d{6}$/),
          isUsed: false,
          attempts: 0,
          expiresAt: expect.any(String),
        })
      );
      expect(result?.otp).toBe('123456');
    });
  });

  describe('findActiveByPhone', () => {
    it('should query with partitionKey and filters', async () => {
      const phone = '+1234567890';
      const mockRecord = { id: 'otp1', otp: '111111' };

      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: [mockRecord] }),
      });

      const result = await otpModel.findActiveByPhone(phone);

      expect(mockContainer.items.query).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.stringContaining('c.phone = @phone AND c.isUsed = false'),
          parameters: expect.arrayContaining([
            { name: '@phone', value: phone },
            {
              name: '@now',
              value: expect.any(String),
            },
          ]),
        }),
        { partitionKey: phone }
      );
      expect(result).toEqual(mockRecord);
    });
  });

  describe('update', () => {
    it('should replace document using ID and phone', async () => {
      const id = 'otp123';
      const phone = '+1234567890';
      const record = { id, phone, otp: '123456', attempts: 1 } as any;

      (mockContainer.item as jest.Mock).mockReturnValue({
        replace: jest.fn().mockResolvedValue({ resource: record }),
      });

      await otpModel.update(id, phone, record);

      expect(mockContainer.item).toHaveBeenCalledWith(id, phone);
    });
  });

  describe('delete', () => {
    it('should call delete on the correct item', async () => {
      const id = 'otp123';
      const phone = '+1234567890';

      (mockContainer.item as jest.Mock).mockReturnValue({
        delete: jest.fn().mockResolvedValue({}),
      });

      await otpModel.delete(id, phone);

      expect(mockContainer.item).toHaveBeenCalledWith(id, phone);
    });
  });
});
