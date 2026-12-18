import { Container, FeedOptions, Resource } from '@azure/cosmos';
import isURL from 'validator/lib/isURL';
import createError from 'http-errors';
import { linksContainer } from 'config/cosmo';
import type { TLink, TNewLink, TUpdateLink } from '@bookmarkly/shared/types';
import {
  linkUpdateSchema,
  LINKS_PAGE_SIZE_DEFAULT,
  toValidationDetails,
  ValidationError,
} from 'utils/validation';
import { etag_of, is_precondition_failed } from 'utils/concurrency';

/**
 * @swagger
 * components:
 *   schemas:
 *     Link:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Unique identifier for the link
 *         userPhone:
 *           type: string
 *           description: Phone number of the user who created the link
 *         url:
 *           type: string
 *           format: uri
 *           description: The URL of the bookmarked link
 *         title:
 *           type: string
 *           maxLength: 200
 *           description: Title of the link
 *         description:
 *           type: string
 *           description: Description of the link
 *         image:
 *           type: string
 *           description: Image URL associated with the link
 *         logo:
 *           type: string
 *           description: Logo URL associated with the link
 *         author:
 *           type: string
 *           description: Author of the content
 *         source:
 *           type: string
 *           description: Source of the content
 *         tags:
 *           type: array
 *           items:
 *             type: string
 *           description: Array of tags associated with the link
 *         read:
 *           type: boolean
 *           description: Whether the link has been read
 *         comments:
 *           type: string
 *           description: User comments for the link
 *         createdAt:
 *           type: string
 *           format: date-time
 *           description: Timestamp when the link was created
 *       required:
 *         - id
 *         - userPhone
 *         - url
 *         - title
 *         - description
 *         - image
 *         - logo
 *         - author
 *         - source
 *         - tags
 *         - read
 *         - comments
 *         - createdAt
 */
export type ILink = TLink;

/**
 * @swagger
 * components:
 *   schemas:
 *     LinkInput:
 *       type: object
 *       properties:
 *         url:
 *           type: string
 *           format: uri
 *           description: The URL of the bookmarked link
 *         title:
 *           type: string
 *           maxLength: 200
 *           description: Title of the link
 *         description:
 *           type: string
 *           description: Description of the link
 *         image:
 *           type: string
 *           description: Image URL associated with the link (optional, defaults to [N/A])
 *         logo:
 *           type: string
 *           description: Logo URL associated with the link (optional, defaults to [N/A])
 *         author:
 *           type: string
 *           description: Author of the content
 *         source:
 *           type: string
 *           description: Source of the content
 *         tags:
 *           type: array
 *           items:
 *             type: string
 *           description: Array of tags associated with the link
 *         read:
 *           type: boolean
 *           description: Whether the link has been read
 *         comments:
 *           type: string
 *           description: User comments for the link
 *       required:
 *         - url
 *         - title
 *         - description
 *         - author
 *         - image
 *         - tags
 */
export type INewLink = TNewLink;

/**
 * @swagger
 * components:
 *   schemas:
 *     LinkUpdate:
 *       type: object
 *       properties:
 *         url:
 *           type: string
 *           format: uri
 *         title:
 *           type: string
 *           maxLength: 200
 *         description:
 *           type: string
 *         image:
 *           type: string
 *         logo:
 *           type: string
 *         author:
 *           type: string
 *         source:
 *           type: string
 *         tags:
 *           type: array
 *           items:
 *             type: string
 *         read:
 *           type: boolean
 *         comments:
 *           type: string
 */
export type IUpdateLink = TUpdateLink;

const validateLink = (data: INewLink) => {
  const errors: string[] = [];
  if (!data.userPhone) errors.push('Valid user phone is required');
  if (!data.url || !isURL(data.url)) errors.push('A valid URL address is required');
  if (data.title && data.title.length > 200) errors.push('Title is too long');

  if (errors.length > 0) throw createError(400, errors.join(', '));
};

/**
 * A service class for managing links within a data container.
 * Provides functionality to create, update, delete, and query link resources.
 */
class LinkModel {
  constructor(private container: Container) {}

  /**
   * Creates a new link resource and saves it to the container.
   *
   * @param {INewLink} linkData - The data required to create a new link, excluding the 'id' and 'createdAt' properties.
   * @throws {Error} Throws an error if 'userPhone' is missing or if 'url' is invalid.
   * @return {Promise<ILink>} A promise that resolves to the newly created link resource.
   */
  async create(linkData: INewLink): Promise<(ILink & Resource) | undefined> {
    validateLink(linkData);

    const newLink = {
      ...linkData,
      image: linkData.image || '[N/A]',
      logo: linkData.logo || '[N/A]',
      createdAt: new Date().toISOString(),
    } as TLink;

    const { resource } = await this.container.items.create(newLink);
    return resource;
  }

  /**
   * Updates an existing link record with the provided data.
   *
   * The replace is conditional on the ETag read a moment earlier, so a link that
   * changed in between fails with 409 instead of silently overwriting the change.
   *
   * @param {string} id - The unique identifier of the link to update.
   * @param {string} userPhone - The phone number associated with the link.
   * @param {Partial<ILink>} updateData - An object containing the fields with updated values.
   * @return {Promise<ILink>} A promise that resolves to the updated link resource.
   * @throws {Error} If the link with the given id and userPhone does not exist, or if it changed concurrently.
   */
  async update(
    id: string,
    userPhone: string,
    updateData: TUpdateLink
  ): Promise<(ILink & Resource) | undefined> {
    const parsed = linkUpdateSchema.safeParse(updateData);

    if (!parsed.success) {
      throw new ValidationError(toValidationDetails(parsed.error, 'link'));
    }

    const { resource: existingItem } = await this.container.item(id, userPhone).read<ILink>();

    if (!existingItem) {
      throw createError(404, 'Link not found');
    }

    const updatedItem: ILink = {
      ...existingItem,
      ...parsed.data,
      id: existingItem.id,
      userPhone: existingItem.userPhone,
    };

    const etag = etag_of(existingItem);

    try {
      const { resource } = await this.container
        .item(id, userPhone)
        .replace(
          updatedItem,
          etag ? { accessCondition: { type: 'IfMatch', condition: etag } } : undefined
        );

      return resource;
    } catch (error) {
      if (is_precondition_failed(error)) {
        throw createError(409, 'Link changed since it was read. Reload it and retry.');
      }

      throw error;
    }
  }

  /**
   * Deletes an item from the container based on the provided ID and user phone.
   *
   * @param {string} id - The unique identifier of the item to be deleted.
   * @param {string} userPhone - The phone number associated with the user of the item to be deleted.
   * @return {Promise<boolean>} Returns a promise that resolves to true when the deletion is successful.
   */
  async delete(id: string, userPhone: string): Promise<boolean> {
    await this.container.item(id, userPhone).delete();
    return true;
  }

  /**
   * Retrieves one page of links for a user, newest first.
   *
   * The query is scoped to the user's partition and bounded by `limit`, so large
   * collections are read one page at a time instead of with a full scan.
   *
   * @param {string} userPhone - The phone number of the user whose items are to be retrieved.
   * @param {object} [options] - Page size and the continuation token returned by the previous page.
   * @return {Promise<{ links: ILink[]; continuationToken: string | null }>} The page and the token for the next one, or null on the last page.
   */
  async findAllByUser(
    userPhone: string,
    options: { limit?: number; continuationToken?: string } = {}
  ): Promise<{ links: ILink[]; continuationToken: string | null }> {
    const querySpec = {
      query: 'SELECT * FROM c WHERE c.userPhone = @phone ORDER BY c.createdAt DESC',
      parameters: [{ name: '@phone', value: userPhone }],
    };

    const feedOptions: FeedOptions = {
      partitionKey: userPhone,
      maxItemCount: options.limit ?? LINKS_PAGE_SIZE_DEFAULT,
    };

    if (options.continuationToken) {
      feedOptions.continuationToken = options.continuationToken;
    }

    const { resources, continuationToken } = await this.container.items
      .query<ILink>(querySpec, feedOptions)
      .fetchNext();

    return { links: resources, continuationToken: continuationToken ?? null };
  }
}

const linkModel = new LinkModel(linksContainer);

export { LinkModel };
export default linkModel;
