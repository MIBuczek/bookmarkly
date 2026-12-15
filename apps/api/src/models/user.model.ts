import { Container, Resource } from '@azure/cosmos';
import { usersContainer } from 'config/cosmo';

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
 *           type: boolean
 *           description: Whether notifications are enabled for the user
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
 */
export interface IUserSettings {
  avatar: string;
  notification: boolean;
  fontSize: number;
  appearance: 'light' | 'dark' | 'system';
  language: string;
}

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
export interface IUser {
  id: string;
  phone: string;
  tokenVersion: number;
  email: string;
  name: string;
  settings: IUserSettings;
  createdAt: string;
  updatedAt: string;
}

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
 *           description: User's full name
 *         settings:
 *           $ref: '#/components/schemas/UserSettings'
 */
export type ISingUpUser = Omit<IUser, 'id' | 'updatedAt' | 'createdAt' | 'tokenVersion'>;

const validateUser = (data: Partial<IUser>) => {
  const errors: string[] = [];

  if (data.phone && !/^\+?[1-9]\d{1,14}$/.test(data.phone)) {
    errors.push('Invalid phone number format');
  }

  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.push('Invalid email format');
  }

  if (errors.length > 0) throw new Error(errors.join(', '));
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
      id: Math.random().toString(36).substring(2, 15),
      ...userData,
      tokenVersion: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { resource } = await this.container.items.create(newUser);
    return resource;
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
   * @param {string} id
   * @param {string} phone - Partition key
   * @param {Partial<IUserSettings>} updatedSettings
   * @returns {Promise<IUser>}
   */
  async update_settings(id: string, phone: string, updatedSettings: Partial<IUserSettings>) {
    const { resource: existingUser } = await this.container.item(id, phone).read<IUser>();

    if (!existingUser) {
      throw new Error('User not found');
    }

    existingUser.settings = { ...existingUser.settings, ...updatedSettings };

    const { resource } = await this.container.item(id, phone).replace(existingUser);

    return resource;
  }

  /**
   * Increments the token version to revoke all current JWTs for this user.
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
