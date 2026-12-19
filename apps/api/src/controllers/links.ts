/**
 * @swagger
 * components:
 *   schemas:
 *     LinkMetadata:
 *       type: object
 *       required: [url, title, description, author, image, keywords]
 *       properties:
 *         url: { type: string, format: uri }
 *         title: { type: string }
 *         description: { type: string }
 *         author: { type: string }
 *         image: { type: string }
 *         keywords:
 *           type: array
 *           items: { type: string }
 */
import { Response } from 'express';
import url_metadata from 'url-metadata';
import { model_metadata } from 'utils/metadata-helpers';
import {
  METADATA_FETCH_OPTIONS,
  MetadataRequestError,
  resolveMetadataUrl,
} from 'utils/metadata-url';
import createError from 'http-errors';
import {
  BaseRequest,
  CreateLinkRequest,
  DeleteLinkRequest,
  MetadataRequest,
  UpdateLinkRequest,
} from 'types/requests';
import linkModel from 'models/link.model';
import { record_event } from 'config/telemetry';
import { linksQuerySchema } from 'utils/validation';
import type {
  TDeleteLinkResponse,
  TGenerateMetadataResponse,
  TLinkResponse,
  TLinksResponse,
} from '@bookmarkly/shared/types';

const isTimeoutError = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }

  const candidate = error as Error & { type?: string; code?: string };

  return (
    candidate.name === 'AbortError' ||
    candidate.type === 'request-timeout' ||
    candidate.code === 'ETIMEDOUT' ||
    /timeout/i.test(candidate.message)
  );
};

const isBlockedFetchError = (error: unknown): boolean =>
  error instanceof Error &&
  /(is not allowed|private ip|reserved ip|dns lookup)/i.test(error.message);

const isTooManyRedirectsError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'unfollowedRedirect' in error;

/**
 * Asynchronous handler function to generate metadata for a given URL.
 *
 * Retrieves URL metadata based on the link provided in the request body, processes
 * the metadata using the specified model, and sends the final structured metadata
 * in the response. In case of an error during execution, logs the error and
 * responds with an appropriate HTTP status and error message.
 *
 * @param {MetadataRequest} req - The HTTP request object containing the URL in the body.
 * @param {Response} res - The HTTP response object used to send back metadata or error.
 */
export const metadata_generator = async (req: MetadataRequest, res: Response) => {
  try {
    const url = await resolveMetadataUrl(req.body?.url);
    const data = await url_metadata(url.toString(), METADATA_FETCH_OPTIONS);
    const final_data = model_metadata(data as Record<string, string>);

    record_event('metadata.fetched');
    const response: TGenerateMetadataResponse = { data: final_data };
    res.status(201).json(response);
  } catch (error) {
    record_event('metadata.failed', {
      reason: error instanceof MetadataRequestError ? 'rejected' : 'fetch',
    });

    if (error instanceof MetadataRequestError) {
      throw createError(error.status, error.message);
    }

    if (isBlockedFetchError(error)) {
      throw createError(400, 'URL resolves to a blocked address');
    }

    if (isTooManyRedirectsError(error)) {
      throw createError(502, 'Too many redirects');
    }

    if (isTimeoutError(error)) {
      throw createError(504, 'Metadata fetch timed out');
    }

    throw createError(502, 'Unable to fetch metadata');
  }
};

/**
 * Handles a request to retrieve a page of links belonging to the authenticated user.
 *
 * The user's phone number comes from the verified JWT. `limit` and
 * `continuationToken` come from the query string and were validated by the route,
 * so this handler only needs the parsed values.
 *
 * @param {BaseRequest} req - The request object, which includes JWT authentication data
 *                            containing the user's phone number.
 * @param {Response} res - The response object used to send back the appropriate HTTP
 *                         response.
 * @throws {Error} If an unexpected exception occurs, the function returns a 500 status
 *                 with an internal server error message or a specific HTTP error response.
 */
export const get_links = async (req: BaseRequest, res: Response) => {
  const phone = req.jwt_encoded?.phone;

  if (!phone) {
    throw createError(401, 'Unauthorized');
  }

  const { limit, continuationToken } = linksQuerySchema.parse(req.query);
  const page = await linkModel.findAllByUser(phone, { limit, continuationToken });

  const response: TLinksResponse = {
    count: page.links.length,
    links: page.links,
    continuationToken: page.continuationToken,
  };
  res.status(200).json(response);
};

/**
 * Asynchronous function to handle the creation of a new link.
 *
 * This function extracts the phone number from the JWT token encoded in the request
 * and verifies its existence. If the phone number is missing, an unauthorized
 * response is sent. The function then accepts metadata from the request body
 * to create a new link, associating it with the authenticated user's phone number.
 *
 * If the creation is successful, a response with status 201 is sent, including
 * the saved link data. In case of an error, it handles both internal server errors
 * and HTTP-specific errors by sending appropriate responses.
 *
 * @param {CreateLinkRequest} req - The request object, which includes the JWT-encoded
 * phone number and the body containing metadata for creating a link.
 * @param {Response} res - The response object used to send back status codes and data.
 * @throws {Error} An internal server error or HTTP error if an issue occurs during
 * the creation or saving of the link.
 */
export const create_link = async (req: CreateLinkRequest, res: Response) => {
  const phone = req.jwt_encoded?.phone;

  if (!phone) {
    throw createError(401, 'Unauthorized');
  }

  const { link } = req.body;

  if (!link) {
    throw createError(400, 'Link is required');
  }

  const savedLink = await linkModel.create({
    ...link,
    userPhone: phone,
  });

  const response: TLinkResponse = {
    message: 'Link saved successfully',
    data: savedLink as TLinkResponse['data'],
  };
  res.status(201).json(response);
};

/**
 * Updates an existing link entry in the database.
 *
 * This function allows a user to update a link's details using its `id` and their authenticated credentials.
 * The updated data is provided in the request body, and the function ensures that the user is authorized to perform the update.
 *
 * @async
 * @function update_link
 * @param {UpdateLinkRequest} req - The authenticated request object containing the `jwt_encoded` property with the user's phone number, `params` for the link `id`, and `body` for the update data.
 * @param {Response} res - The response object used to send the update response or error messages.
 * @throws {Error} If there is an unexpected error during the operation.
 *
 * Error Responses:
 * - 401 Unauthorized: If the `phone` number is not present or invalid in the request.
 * - 400 Bad Request: If the `id` parameter is not provided in the request URL.
 * - 500 Internal Server Error: If an unexpected error occurs that is not an HTTP-specific error.
 * - Other HTTP-specific errors if thrown during the execution.
 *
 * Success Response:
 * - 200 OK: If the link is successfully updated. Includes a success message and updated link data.
 */
export const update_link = async (req: UpdateLinkRequest, res: Response) => {
  const phone = req.jwt_encoded?.phone;
  const { id } = req.params;
  const { link } = req.body;

  if (!phone) {
    throw createError(401, 'Unauthorized');
  }

  if (!id) {
    throw createError(400, 'ID is required');
  }

  if (!link) {
    throw createError(400, 'Link is required');
  }

  const updatedLink = await linkModel.update(id, phone, link);

  const response: TLinkResponse = {
    message: 'Link updated successfully',
    data: updatedLink as TLinkResponse['data'],
  };
  res.status(200).json(response);
};

/**
 * Asynchronously handles the deletion of a link associated with a user.
 *
 * This function requires a valid JWT containing the user's phone number
 * and the ID of the link to be deleted, which should be provided as a
 * route parameter. It performs authentication and input validation, and
 * then deletes the link from the database if all checks pass. Finally,
 * it responds with a success message and the ID of the deleted link.
 *
 * @param {DeleteLinkRequest} req - The request object containing JWT and parameters.
 * @param {Response} res - The response object for sending the result back to the client.
 * @throws {Error} Throws a 401 error if the request is unauthorized.
 * @throws {Error} Throws a 400 error if the link ID is not provided.
 */
export const delete_link = async (req: DeleteLinkRequest, res: Response) => {
  const phone = req.jwt_encoded?.phone;
  const { id } = req.params;

  if (!phone) {
    throw createError(401, 'Unauthorized');
  }

  if (!id) {
    throw createError(400, 'Link ID is required');
  }

  await linkModel.delete(id, phone);

  const response: TDeleteLinkResponse = {
    message: 'Link deleted successfully',
    id: id,
  };
  res.status(200).json(response);
};
