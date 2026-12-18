import { Response } from 'express';
import debug from 'debug';
import { sendSMS } from 'config/twilio';
import { record_event } from 'config/telemetry';
import { enforceOtpSendLimit } from 'middleware/otp-rate-limit';
import { generateToken, isValidPhoneNumber, MAX_ATTEMPTS, verifyToken } from 'utils/auth-helpers';
import { SingInRequest, SingUpRequest, VerifyCodeRequest } from 'types/requests';
import createError from 'http-errors';
import userModel from 'models/user.model';
import otpModel from 'models/otp.model';
import { otpMatches } from 'utils/otp';
import { JWTVerified } from 'types/auth';
import type {
  TSignInResponse,
  TSignUpResponse,
  TVerifyCodeResponse,
  TVerifySessionResponse,
} from '@bookmarkly/shared/types';

const log = debug('app:auth');

const cleanupFailedSignUp = async (
  createdUser: { id: string } | undefined,
  otpData: { id: string } | undefined,
  phone: string
): Promise<void> => {
  if (otpData?.id) {
    try {
      await otpModel.delete(otpData.id, phone);
    } catch (error) {
      log('Failed to delete OTP during sign-up compensation:', error);
    }
  }

  if (createdUser) {
    try {
      await userModel.delete(createdUser.id, phone);
    } catch (error) {
      log('Failed to delete user during sign-up compensation:', error);
    }
  }
};

/**
 * Handles user sign-up requests by validating input, checking for existing users,
 * and creating a new user. Sends a One-Time Password (OTP) for verification.
 *
 * This function performs the following steps:
 * - Validates the presence of required user details and phone number.
 * - Checks if the provided phone number conforms to the E.164 format.
 * - Creates the user atomically when the phone number is new.
 * - Reuses the existing user and resends an OTP when the phone number is already registered.
 * - Generates a One-Time Password (OTP) with a validity of 5 minutes.
 * - Stores the OTP details in a persistent storage system.
 * - Sends the OTP to the user's phone number via SMS.
 * - Returns a response indicating successful registration and OTP delivery.
 *
 * Errors:
 * - Throws a `400 Bad Request` error if required user details or phone number are missing.
 * - Throws a `400 Bad Request` error for invalid phone number format.
 * - Deletes a newly created user if OTP creation or SMS delivery fails, so retries are safe.
 *
 * @param {SingUpRequest} req - The HTTP request object, including user details and phone number in the request body.
 * @param {Response} res - The HTTP response object used to send back the status and response message.
 * @throws {Error} Throws appropriate HTTP errors based on validation failures.
 * @returns {Promise<void>} Resolves when the process is complete without errors or rejects otherwise.
 */
export const sign_up = async (req: SingUpRequest, res: Response): Promise<void> => {
  const { user } = req.body;

  if (!user || !user.phone) {
    throw createError(400, 'Phone number and user details are required');
  }

  if (!isValidPhoneNumber(user.phone)) {
    throw createError(400, 'Invalid phone number format. Use E.164 format (e.g., +1234567890)');
  }

  const { user: savedUser, created } = await userModel.createIfAbsent(user);
  let otpData: Awaited<ReturnType<typeof otpModel.upsert>> | undefined;

  try {
    otpData = await otpModel.upsert(user.phone);

    if (!otpData?.otp) {
      throw createError(500, 'Error generating OTP');
    }

    await sendSMS(user.phone, `Your verification code is: ${otpData.otp}. Valid for 5 minutes.`);
  } catch (error) {
    await cleanupFailedSignUp(created ? savedUser : undefined, otpData, user.phone);
    throw error;
  }

  record_event('auth.sign_up', { new_user: created });

  const response: TSignUpResponse = {
    message: 'Registration request accepted. OTP sent successfully to your phone',
    userId: savedUser.id,
  };
  res.status(201).json(response);
};

/**
 * Handles the sign-in process by generating and sending a one-time password (OTP) to the user's phone number.
 *
 * This function validates the provided phone number, ensuring it meets the standard E.164 format. If the phone
 * number is invalid or missing, an error is thrown. When the phone belongs to a user, an OTP is generated, stored
 * securely, and sent via SMS. Unknown phones receive the same response without an SMS, which prevents account
 * enumeration. The OTP remains valid for 5 minutes.
 *
 * @param {Request} req - The Express request object containing the user's phone number in the body.
 * @param {Response} res - The Express response object used to send a success message and the phone number for verification.
 * @throws {createError} 400 - If the phone number is missing or is in an invalid format.
 * @returns {Promise<void>} - A promise resolving to a generic response with the phone number.
 */
export const sing_in = async (req: SingInRequest, res: Response): Promise<void> => {
  const { phone } = req.body;

  if (!phone) {
    throw createError(400, 'Phone number is required');
  }

  if (!isValidPhoneNumber(phone)) {
    throw createError(400, 'Invalid phone number format. Use E.164 format (e.g., +1234567890)');
  }

  const user = await userModel.findByPhone(phone);

  if (user) {
    if (!enforceOtpSendLimit(req, res)) return;

    const otpData = await otpModel.upsert(user.phone);

    if (!otpData?.otp) {
      throw createError(500, 'Error generating OTP');
    }

    await sendSMS(phone, `Your verification code is: ${otpData.otp}. Valid for 5 minutes.`);
  } else {
    log('Sign-in requested for a phone without a user');
  }

  record_event('auth.sign_in', { known_user: Boolean(user) });

  const response: TSignInResponse = {
    message: 'If this phone number is registered, a verification code has been sent.',
    phone,
  };
  res.status(200).json(response);
};

/**
 * Verifies a one-time password (OTP) for a given phone number and authenticates the user if valid.
 *
 * This function is an asynchronous request handler designed to verify the OTP provided in the request body.
 * It ensures that the phone number and OTP are valid, that the OTP has not expired, and that the verification
 * attempts have not exceeded the allowed limit. Upon successful verification, the user is authenticated
 * and a token is generated for further requests.
 *
 * @param {VerifyCodeRequest} req - The HTTP request object containing the phone number and OTP to verify.
 * @param {Response} res - The HTTP response object used to return the verification result.
 *
 * @throws {Error} Throws a 400 error if the phone number or OTP is missing or invalid.
 * @throws {Error} Throws a 401 error if no active OTP is found, or if the OTP is invalid or exceeds allowed attempts.
 * @throws {Error} Throws a 404 error if the user associated with the phone number is not found after verification.
 *
 * @returns {Promise<void>} Resolves with a response containing a success message,
 * user information, and authentication token upon successful verification. Returns undefined in case of certain failures.
 */
export const verify_code = async function (req: VerifyCodeRequest, res: Response): Promise<void> {
  const { phone, otp } = req.body;

  if (!phone || !otp) {
    throw createError(400, 'Phone number and OTP are required');
  }

  if (!isValidPhoneNumber(phone)) {
    throw createError(400, 'Invalid phone number format');
  }

  const otpRecord = await otpModel.findActiveByPhone(phone);

  if (!otpRecord) {
    record_event('auth.verify_failure', { reason: 'no_active_otp' });
    throw createError(401, 'No active OTP found');
  }

  if (otpRecord.attempts >= MAX_ATTEMPTS) {
    await otpModel.delete(otpRecord.id, phone);
    record_event('auth.verify_failure', { reason: 'attempts_exceeded' });
    throw createError(401, 'Maximum verification attempts exceeded. Please request a new OTP.');
  }

  if (!otpMatches(otp, otpRecord.otpHash)) {
    otpRecord.attempts += 1;
    await otpModel.update(otpRecord.id, phone, otpRecord);
    record_event('auth.verify_failure', {
      reason: 'invalid_otp',
      attempts_remaining: MAX_ATTEMPTS - otpRecord.attempts,
    });
    throw createError(
      401,
      `Invalid OTP - ${MAX_ATTEMPTS - otpRecord.attempts} attempts remaining.`
    );
  }

  await otpModel.delete(otpRecord.id, phone);

  const user = await userModel.findByPhone(phone);

  if (!user) {
    record_event('auth.verify_failure', { reason: 'user_missing' });
    throw createError(404, 'User not found');
  }

  const token = generateToken(user);
  record_event('auth.verify_success');

  const response: TVerifyCodeResponse = {
    message: 'Successfully authenticated',
    user,
    token,
  };
  res.status(200).json(response);
};

/**
 * Verifies if the provided JWT token is valid, unexpired, and current.
 *
 * A token is rejected when its version claim no longer matches the user's
 * tokenVersion, which is how revocation invalidates existing sessions.
 *
 * @param {Request} req - The HTTP request object containing the token in headers.
 * @param {Response} res - The HTTP response object.
 */
export const verify_session = async (req: VerifyCodeRequest, res: Response): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    throw createError(401, 'Bearer token is required');
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token) as JWTVerified | null;

  if (
    !decoded ||
    typeof decoded === 'string' ||
    typeof decoded.version !== 'number' ||
    !decoded.phone
  ) {
    const response: TVerifySessionResponse = {
      valid: false,
      token: null,
      user: null,
    };
    res.status(200).json(response);
    return;
  }

  const user = await userModel.findByPhone(decoded.phone);

  if (!user) {
    throw createError(404, 'User no longer exists');
  }

  if (user.tokenVersion !== decoded.version) {
    const response: TVerifySessionResponse = {
      valid: false,
      token: null,
      user: null,
    };
    res.status(200).json(response);
    return;
  }

  const refreshedToken = generateToken(user);

  const response: TVerifySessionResponse = {
    token: refreshedToken,
    valid: true,
    user,
  };
  res.status(200).json(response);
};
