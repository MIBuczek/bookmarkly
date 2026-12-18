import { Container, Resource } from '@azure/cosmos';
import { usersContainer } from 'config/cosmo';
import createError from 'http-errors';
import type { TAddUser, TUser, TUserSettings } from '@bookmarkly/shared/types';
import { etag_of, is_precondition_failed } from 'utils/concurrency';

/**
 * @swagger
 * components:
 *   schemas:
 *     UserSettings:
 *       type: object
 *       properties:
 *         avatar:
 *           type: string
 *           description: URL or path to user's avatar image
 *         notification:
 *           type: string
 *           enum: [granted, denied, undetermined]
 *           description: Expo push-notification permission status
 *         fontSize:
 *           type: integer
 *           description: User's preferred font size (in pixels)'
 *         appearance:
 *           type: string
 *           enum: [light, dark, system]
 *           description: User's preferred theme appearance
 *         language:
 *           type: string
 *           description: User's preferred language code (e.g., en, es, fr)
 *       required:
 *         - avatar
 *         - fontSize
 *         - notification
 *         - appearance
 *         - language
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     UserSettingsUpdate:
 *       type: object
 *       properties:
 *         avatar:
 *           type: string
 *         fontSize:
 *           type: integer
 *         notification:
 *           type: string
 *           enum: [granted, denied, undetermined]
 *         appearance:
 *           type: string
 *           enum: [light, dark, system]
 *         language:
 *           type: string
 */
export type IUserSettings = TUserSettings;

/**
 * @swagger
 * components:
 *   schemas:
 *     User:
 *       type: object
 *       required:
 *         - id
 *         - phone
 *         - email
 *         - name
 *       properties:
 *         id:
 *           type: string
 *           description: Unique identifier for the user
 *         phone:
 *           type: string
 *           description: User's phone number (E.164 format recommended)
 *           pattern: '^\+?[1-9]\d{1,14}$'
 *         tokenVersion:
 *           type: integer
 *           description: Version number for JWT tokens, incremented when tokens are revoked
 *         email:
 *           type: string
 *           format: email
 *           description: User's email address
 *         name:
 *           type: string
 *           maxLength: 50
 *           description: User's full name
 *         settings:
 *           $ref: '#/components/schemas/UserSettings'
 *         createdAt:
 *           type: string
 *           format: date-time
 *           description: Timestamp when the user was created
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           description: Timestamp when the user was last updated
 */
export type IUser = TUser;

/**
 * @swagger
 * components:
 *   schemas:
 *     SignUpUser:
 *       type: object
 *       required:
 *         - phone
 *         - email
 *         - name
 *         - settings
 *       properties:
 *         phone:
 *           type: string
 *           description: User's phone number (E.164 format recommended)
 *           pattern: '^\+?[1-9]\d{1,14}$'
 *         email:
 *           type: string
 *           format: email
 *           description: User's email address
 *         name:
 *           type: string
 *           maxLength: 50
 *           description: User's full name
 *         settings:
 *           $ref: '#/components/schemas/UserSettings'
 */
export type ISingUpUser = TAddUser;

const isCosmosConflict = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;

  const candidate = error as { code?: unknown; statusCode?: unknown };
  return candidate.code === 409 || candidate.code === 'Conflict' || candidate.statusCode === 409;
};

const validateUser = (data: Partial<IUser>) => {
  const errors: string[] = [];

  if (data.phone && !/^\+?[1-9]\d{1,14}$/.test(data.phone)) {
    errors.push('Invalid phone number format');
  }

  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.push('Invalid email format');
  }

  if (errors.length > 0) throw createError(400, errors.join(', '));
};

class UserModel {
  constructor(private container: Container) {}

  /**
   * Creates a new user resource.
   *
   * @param {ISingUpUser} userData
   * @returns {Promise<IUser>}
   */
  async create(userData: ISingUpUser): Promise<(IUser & Resource) | undefined> {
    validateUser(userData);

    const newUser: IUser = {
      ...userData,
      id: userData.phone,
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { resource } = await this.container.items.create(newUser);
    return resource;
  }

  /**
   * Creates a user unless the phone already has one.
   *
   * The document ID is the phone number, so Cosmos DB's atomic create rejects a
   * concurrent duplicate with 409. The conflict is resolved by reading the winner.
   *
   * @param {ISingUpUser} userData
   * @returns {Promise<{ user: IUser; created: boolean }>}
   */
  async createIfAbsent(userData: ISingUpUser): Promise<{ user: IUser; created: boolean }> {
    const existing = await this.findByPhone(userData.phone);

    if (existing) {
      return { user: existing, created: false };
    }

    try {
      const created = await this.create(userData);

      if (!created) {
        throw new Error('Failed to create user');
      }

      return { user: created, created: true };
    } catch (error) {
      if (isCosmosConflict(error)) {
        const concurrent = await this.findByPhone(userData.phone);

        if (concurrent) {
          return { user: concurrent, created: false };
        }
      }

      throw error;
    }
  }

  /**
   * Finds a user by their unique phone number.
   *
   * @param {string} phone
   * @returns {Promise<IUser | undefined>}
   */
  async findByPhone(phone: string) {
    const querySpec = {
      query: 'SELECT * FROM c WHERE c.phone = @phone',
      parameters: [{ name: '@phone', value: phone }],
    };
    const { resources } = await this.container.items
      .query<IUser>(querySpec, { partitionKey: phone })
      .fetchAll();
    return resources[0];
  }

  /**
   * Updates user information.
   *
   * The replace is conditional on the ETag read a moment earlier, so settings that
   * changed in between fail with 409 instead of silently overwriting the change.
   *
   * @param {string} id
   * @param {string} phone - Partition key
   * @param {Partial<IUserSettings>} updatedSettings
   * @returns {Promise<IUser>}
   */
  async update_settings(id: string, phone: string, updatedSettings: Partial<IUserSettings>) {
    const { resource: existingUser } = await this.container.item(id, phone).read<IUser>();

    if (!existingUser) {
      throw createError(404, 'User not found');
    }

    existingUser.settings = { ...existingUser.settings, ...updatedSettings };

    const etag = etag_of(existingUser);

    try {
      const { resource } = await this.container
        .item(id, phone)
        .replace(
          existingUser,
          etag ? { accessCondition: { type: 'IfMatch', condition: etag } } : undefined
        );

      return resource;
    } catch (error) {
      if (is_precondition_failed(error)) {
        throw createError(409, 'Settings changed since they were read. Reload them and retry.');
      }

      throw error;
    }
  }

  /**
   * Deletes a user document.
   *
   * @param {string} id
   * @param {string} phone
   */
  async delete(id: string, phone: string): Promise<void> {
    await this.container.item(id, phone).delete();
  }

  /**
   * Increments the token version to revoke all current JWTs for this user.
   *
   * The change takes effect on the next authenticated request because
   * `verify_jwt` compares the token version with this field.
   *
   * @param {string} id
   * @param {string} phone
   */
  async revokeTokens(id: string, phone: string) {
    const { resource: user } = await this.container.item(id, phone).read<IUser>();
    if (user) {
      user.tokenVersion += 1;
      await this.container.item(id, phone).replace(user);
    }
  }
}

const userModel = new UserModel(usersContainer);

export default userModel;
