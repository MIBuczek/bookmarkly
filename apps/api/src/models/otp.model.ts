import { Container, Resource } from '@azure/cosmos';
import { otpContainer } from 'config/cosmo';

/**
 * @swagger
 * components:
 *   schemas:
 *     OTP:
 *       type: object
 *       required:
 *         - id
 *         - phone
 *         - otp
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
 *         otp:
 *           type: string
 *           description: 6-digit OTP code
 *           example: "123456"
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
export interface IOTP {
  id: string;
  phone: string; // Partition Key
  otp: string;
  expiresAt: string;
  isUsed: boolean;
  attempts: number;
}

class OTPModel {
  constructor(private container: Container) {}

  /**
   * Upserts an OTP document.
   *
   * @param {string} phone - The phone number to generate OTP for
   * @returns {Promise<IOTP & Resource | undefined>} The created OTP document
   */
  async upsert(phone: string): Promise<(IOTP & Resource) | undefined> {
    const otp = this.generateOTPDocument(phone);
    const { resource } = await this.container.items.upsert<IOTP>(otp);
    return resource;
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
   * Generates a random 6-digit OTP (One-Time Password) code as a string.
   * The generated code consists of numbers between 100000 and 999999.
   *
   * @return {string} A 6-digit OTP code as a string.
   */
  private generateOTPCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Generates a one-time password (OTP) document for a given phone number.
   *
   * @param {string} phone - The phone number for which the OTP document is generated.
   * @return {Object} An object containing the OTP, expiration time, usage status, and metadata.
   */
  private generateOTPDocument(phone: string) {
    const otp = this.generateOTPCode();
    const expirationTime = new Date();
    expirationTime.setMinutes(expirationTime.getMinutes() + 5);

    return {
      id: Math.random().toString(36).substring(2),
      phone,
      otp,
      expiresAt: expirationTime.toISOString(),
      isUsed: false,
      attempts: 0,
    };
  }
}

const otpModel = new OTPModel(otpContainer);
export default otpModel;
