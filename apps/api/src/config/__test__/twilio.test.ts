import twilio from 'twilio';
import { sendSMS } from '../twilio';

jest.mock('twilio', () => ({
  __esModule: true,
  default: jest.fn(() => ({
    messages: {
      create: jest.fn(),
    },
  })),
}));

const mockClient = (twilio as unknown as jest.Mock).mock.results[0].value as {
  messages: { create: jest.Mock };
};

describe('Twilio SMS', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the Twilio message id on success', async () => {
    mockClient.messages.create.mockResolvedValue({ sid: 'SM123' });

    await expect(sendSMS('+1234567890', 'hello')).resolves.toEqual({
      success: true,
      messageId: 'SM123',
    });

    expect(mockClient.messages.create).toHaveBeenCalledWith({
      body: 'hello',
      to: '+1234567890',
      from: process.env.TWILIO_PHONE_NUMBER,
    });
  });

  it('throws a stable error when Twilio rejects', async () => {
    mockClient.messages.create.mockRejectedValue(new Error('Twilio unavailable'));

    await expect(sendSMS('+1234567890', 'hello')).rejects.toThrow('Failed to send SMS');
  });
});
