import { Container, Resource } from '@azure/cosmos';
import { otpContainer } from 'config/cosmo';
import type { TOTP } from '@bookmarkly/shared/types';
import { generateOTPCode, hashOTP, otpDocumentId, OTP_EXPIRY_MINUTES } from 'utils/otp';

/**
 * @swagger
 * components:
 *   schemas:
 *     OTP:
 *       type: object
 *       required:
 *         - id
 *         - phone
 *         - otpHash
 *         - expiresAt
 *         - isUsed
 *         - attempts
 *       properties:
 *         id:
 *           type: string
 *           description: Unique identifier for the OTP document
 *           example: "abc123xyz"
 *         phone:
 *           type: string
 *           description: Phone number (partition key)
 *           example: "+1234567890"
 *         otpHash:
 *           type: string
 *           description: HMAC-SHA256 hash of the 6-digit OTP code
 *           example: "a1b2c3d4e5f6"
 *         expiresAt:
 *           type: string
 *           format: date-time
 *           description: ISO 8601 timestamp when OTP expires
 *           example: "2024-01-15T10:30:00.000Z"
 *         isUsed:
 *           type: boolean
 *           description: Whether the OTP has been used
 *           example: false
 *         attempts:
 *           type: integer
 *           description: Number of verification attempts
 *           example: 0
 */
export type IOTP = TOTP;

class OTPModel {
  constructor(private container: Container) {}

  /**
   * Creates a new OTP for the phone, invalidating every previous OTP document.
   *
   * The document ID is deterministic per phone, so concurrent requests cannot leave
   * multiple active codes. The plaintext code is returned only to the caller for SMS
   * delivery; only its HMAC is persisted.
   *
   * @param {string} phone - The phone number to generate OTP for
   * @returns {Promise<(IOTP & Resource & { otp: string }) | undefined>} The created OTP document with the plaintext code
   */
  async upsert(phone: string): Promise<(IOTP & Resource & { otp: string }) | undefined> {
    const otp = generateOTPCode();
    const otpDocument = this.generateOTPDocument(phone, otp);

    await this.deleteAllByPhone(phone);

    const { resource } = await this.container.items.upsert<IOTP>(otpDocument);
    return resource ? { ...resource, otp } : undefined;
  }

  private async deleteAllByPhone(phone: string): Promise<void> {
    const querySpec = {
      query: 'SELECT c.id FROM c WHERE c.phone = @phone',
      parameters: [{ name: '@phone', value: phone }],
    };

    const { resources } = await this.container.items
      .query<{ id: string }>(querySpec, { partitionKey: phone })
      .fetchAll();

    await Promise.all(resources.map(({ id }) => this.delete(id, phone)));
  }

  /**
   * Finds the most recent active OTP for a phone number.
   *
   * @param {string} phone - The phone number to find OTP for
   * @returns {Promise<IOTP | undefined>} The active OTP document or undefined
   */
  async findActiveByPhone(phone: string): Promise<IOTP | undefined> {
    const querySpec = {
      query:
        'SELECT * FROM c WHERE c.phone = @phone AND c.isUsed = false AND c.expiresAt > @now ORDER BY c.expiresAt DESC',
      parameters: [
        { name: '@phone', value: phone },
        { name: '@now', value: new Date().toISOString() },
      ],
    };

    const { resources } = await this.container.items
      .query<IOTP>(querySpec, { partitionKey: phone })
      .fetchAll();

    return resources[0];
  }

  /**
   * Updates an existing OTP record.
   *
   * @param {string} id - The OTP document ID
   * @param {string} phone - The phone number (partition key)
   * @param {IOTP} otpRecord - The updated OTP record
   * @returns {Promise<IOTP & Resource | undefined>} The updated OTP document
   */
  async update(id: string, phone: string, otpRecord: IOTP): Promise<(IOTP & Resource) | undefined> {
    const { resource } = await this.container.item(id, phone).replace<IOTP>(otpRecord);
    return resource;
  }

  /**
   * Deletes an OTP record by ID and phone (partition key).
   *
   * @param {string} id - The OTP document ID
   * @param {string} phone - The phone number (partition key)
   * @returns {Promise<void>}
   */
  async delete(id: string, phone: string): Promise<void> {
    await this.container.item(id, phone).delete();
  }

  /**
   * Generates a one-time password (OTP) document for a given phone number.
   *
   * @param {string} phone - The phone number for which the OTP document is generated.
   * @param {string} otp - The plaintext OTP code; only its HMAC is stored.
   * @return {IOTP} An object containing the OTP hash, expiration time, usage status, and metadata.
   */
  private generateOTPDocument(phone: string, otp: string): IOTP {
    const expirationTime = new Date();
    expirationTime.setMinutes(expirationTime.getMinutes() + OTP_EXPIRY_MINUTES);

    return {
      id: otpDocumentId(phone),
      phone,
      otpHash: hashOTP(otp),
      expiresAt: expirationTime.toISOString(),
      isUsed: false,
      attempts: 0,
    };
  }
}

const otpModel = new OTPModel(otpContainer);
export default otpModel;
