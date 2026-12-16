import { Response } from 'express';
import { UpdateUserSettingsRequest } from 'types/requests';
import userModel from 'models/user.model';
import createError from 'http-errors';
import type { TUpdateUserSettingsResponse } from '@bookmarkly/shared/types';

/**
 * Updates the user's settings in the database.
 *
 * This method retrieves the user by their unique ID, updates their `settings` field,
 * and refreshes the `updatedAt` timestamp.
 *
 * @param {UpdateUserSettingsRequest} req - The HTTP request containing the `id` and `settings` in the body.
 * @param {Response} res - The HTTP response object.
 */
export const user_settings = async (req: UpdateUserSettingsRequest, res: Response) => {
  const { settings } = req.body;

  const phone = req.jwt_encoded?.phone;

  if (!phone) {
    throw createError(401, 'Unauthorized');
  }

  if (!settings) {
    throw createError(404, 'Settings is required');
  }

  const user = await userModel.findByPhone(phone);

  if (!user) {
    throw createError(404, 'User not found');
  }

  const savedUser = await userModel.update_settings(user.id, phone, settings);

  const response: TUpdateUserSettingsResponse = {
    message: 'User settings updated successfully',
    settings: savedUser?.settings as TUpdateUserSettingsResponse['settings'],
  };
  res.status(200).json(response);
};
