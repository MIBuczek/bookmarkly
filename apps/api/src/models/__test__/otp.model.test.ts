import { Container } from '@azure/cosmos';
import otpModelDefault from '../otp.model';
import { hashOTP, otpDocumentId } from 'utils/otp';

describe('OTPModel', () => {
  let mockContainer: jest.Mocked<Container>;
  let otpModel: any;
  let deleteMock: jest.Mock;

  beforeEach(() => {
    deleteMock = jest.fn().mockResolvedValue({});
    mockContainer = {
      items: {
        upsert: jest.fn(),
        query: jest.fn(),
      },
      item: jest.fn().mockReturnValue({
        delete: deleteMock,
        replace: jest.fn(),
      }),
    } as any;

    const OTPModelClass = (otpModelDefault as any).constructor;
    otpModel = new OTPModelClass(mockContainer);
  });

  describe('upsert', () => {
    it('stores only an HMAC of the generated six-digit OTP', async () => {
      const phone = '+1234567890';
      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: [{ id: 'legacy-id' }] }),
      });
      (mockContainer.items.upsert as jest.Mock).mockImplementation(async (document) => ({
        resource: document,
      }));

      const result = await otpModel.upsert(phone);
      const persisted = (mockContainer.items.upsert as jest.Mock).mock.calls[0][0];

      expect(persisted).toEqual(
        expect.objectContaining({
          id: otpDocumentId(phone),
          phone,
          otpHash: expect.stringMatching(/^[a-f0-9]{64}$/),
          isUsed: false,
          attempts: 0,
          expiresAt: expect.any(String),
        })
      );
      expect(persisted).not.toHaveProperty('otp');
      expect(result?.otp).toMatch(/^\d{6}$/);
      expect(result?.otpHash).toBe(hashOTP(result.otp));
      expect(mockContainer.item).toHaveBeenCalledWith('legacy-id', phone);
    });

    it('invalidates previous OTP documents and keeps one deterministic ID per phone', async () => {
      const phone = '+1234567890';
      const fetchAll = jest
        .fn()
        .mockResolvedValueOnce({ resources: [{ id: 'old-1' }, { id: 'old-2' }] })
        .mockResolvedValueOnce({ resources: [{ id: otpDocumentId(phone) }] });
      (mockContainer.items.query as jest.Mock).mockReturnValue({ fetchAll });
      (mockContainer.items.upsert as jest.Mock).mockImplementation(async (document) => ({
        resource: document,
      }));

      await otpModel.upsert(phone);
      await otpModel.upsert(phone);

      const upsertCalls = (mockContainer.items.upsert as jest.Mock).mock.calls;
      expect(upsertCalls[0][0].id).toBe(otpDocumentId(phone));
      expect(upsertCalls[1][0].id).toBe(otpDocumentId(phone));
      expect(mockContainer.item).toHaveBeenNthCalledWith(1, 'old-1', phone);
      expect(mockContainer.item).toHaveBeenNthCalledWith(2, 'old-2', phone);
      expect(mockContainer.item).toHaveBeenNthCalledWith(3, otpDocumentId(phone), phone);
    });
  });

  describe('findActiveByPhone', () => {
    it('queries unexpired unused OTPs with partitionKey and expiry filter', async () => {
      const phone = '+1234567890';
      const mockRecord = { id: 'otp1', otpHash: 'hash' };

      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: [mockRecord] }),
      });

      const result = await otpModel.findActiveByPhone(phone);

      expect(mockContainer.items.query).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.stringContaining(
            'c.phone = @phone AND c.isUsed = false AND c.expiresAt > @now'
          ),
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

    it('returns undefined when no unexpired OTP exists', async () => {
      const phone = '+1234567890';
      (mockContainer.items.query as jest.Mock).mockReturnValue({
        fetchAll: jest.fn().mockResolvedValue({ resources: [] }),
      });

      await expect(otpModel.findActiveByPhone(phone)).resolves.toBeUndefined();
    });
  });

  describe('update', () => {
    it('should replace document using ID and phone', async () => {
      const id = 'otp123';
      const phone = '+1234567890';
      const record = { id, phone, otpHash: hashOTP('123456'), attempts: 1 } as any;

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

      await otpModel.delete(id, phone);

      expect(mockContainer.item).toHaveBeenCalledWith(id, phone);
      expect(deleteMock).toHaveBeenCalled();
    });
  });
});
