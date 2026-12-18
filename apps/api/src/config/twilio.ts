import twilio from 'twilio';
import { record_event, track_exception } from 'config/telemetry';
import { SentSmsResponse } from '../types/auth';
import dotenv from 'dotenv';
import debug from 'debug';

dotenv.config();
const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

const log = debug('app:sms');

/**
 * Sends an SMS message to the specified phone number.
 *
 * @param {string} phone - The recipient's phone number in E.164 format.
 * @param {string} message - The text message to be sent.
 * @return {Promise<{success: boolean, messageId: string}>} A promise that resolves with an object containing the success status and the message identifier.
 * @throws {Error} If the SMS sending process fails.
 */
export async function sendSMS(phone: string, message: string): Promise<SentSmsResponse> {
  try {
    const result = await client.messages.create({
      body: message,
      to: phone,
      from: process.env.TWILIO_PHONE_NUMBER,
    });
    record_event('otp.sent');
    return { success: true, messageId: result.sid };
  } catch (error) {
    log('SMS sending failed: %O', error);
    record_event('otp.failed');
    track_exception(new Error('Failed to send SMS'));
    throw new Error('Failed to send SMS');
  }
}
