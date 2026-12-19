import { Response, Router } from 'express';
import { sign_up, sing_in, verify_code, verify_session } from 'controllers/auth';
import { user_settings } from 'controllers/user';
import { verify_jwt } from 'middleware/verify-jwt';
import {
  create_link,
  delete_link,
  get_links,
  metadata_generator,
  update_link,
} from 'controllers/links';
import { catch_async } from 'middleware/error-handler';
import { createRateLimiter, ipKeyGenerator, phoneKeyGenerator } from 'middleware/rate-limit';
import { otpSendLimiters } from 'middleware/otp-rate-limit';
import { get_request_id } from 'middleware/request-id';
import { validate } from 'middleware/validate';
import { usersContainer } from 'config/cosmo';
import { rateLimitConfig } from 'config/rate-limit';
import { check_readiness } from 'utils/health';
import { log_event } from 'utils/log';
import {
  createLinkRequestSchema,
  linkIdParamSchema,
  linksQuerySchema,
  metadataRequestSchema,
  signInRequestSchema,
  signUpRequestSchema,
  updateLinkRequestSchema,
  userSettingsRequestSchema,
  verifyCodeRequestSchema,
} from 'utils/validation';

/**
 * @openapi
 * components:
 *   schemas:
 *     JWTClaims:
 *       type: object
 *       required: [userId, phone, version, iss, aud, exp]
 *       properties:
 *         userId:
 *           type: string
 *           format: uuid
 *         phone:
 *           type: string
 *           example: "+1234567890"
 *         version:
 *           type: integer
 *           description: Must match User.tokenVersion. Incrementing it revokes older tokens.
 *           example: 0
 *         iss:
 *           type: string
 *           example: bookmarkly-api
 *         aud:
 *           type: string
 *           example: bookmarkly-app
 *         exp:
 *           type: integer
 *           format: int64
 *           description: Unix expiry timestamp, 24 hours after issue.
 *     ValidationError:
 *       type: object
 *       required: [error, message, details]
 *       properties:
 *         error:
 *           type: string
 *           example: ValidationError
 *         message:
 *           type: string
 *           example: Invalid request payload
 *         details:
 *           type: array
 *           items:
 *             type: object
 *             required: [path, message]
 *             properties:
 *               path:
 *                 type: string
 *                 example: link.url
 *               message:
 *                 type: string
 *                 example: A valid URL address is required
 */

const router = Router();

const authIpLimiter = createRateLimiter({
  name: 'auth-ip',
  windowMs: rateLimitConfig.authWindowMs,
  limit: rateLimitConfig.authMax,
  keyGenerator: ipKeyGenerator,
  message: 'Too many authentication requests. Please try again later.',
});

const verifyCodeIpLimiter = createRateLimiter({
  name: 'verify-code-ip',
  windowMs: rateLimitConfig.verifyPhoneWindowMs,
  limit: rateLimitConfig.verifyIpMax,
  keyGenerator: ipKeyGenerator,
  message: 'Too many verification attempts. Please try again later.',
  skipSuccessfulRequests: true,
});

const verifyCodePhoneLimiter = createRateLimiter({
  name: 'verify-code-phone',
  windowMs: rateLimitConfig.verifyPhoneWindowMs,
  limit: rateLimitConfig.verifyPhoneMax,
  keyGenerator: phoneKeyGenerator,
  message: 'Too many verification attempts. Please try again later.',
  skipSuccessfulRequests: true,
});

const metadataIpLimiter = createRateLimiter({
  name: 'metadata-ip',
  windowMs: rateLimitConfig.metadataWindowMs,
  limit: rateLimitConfig.metadataMax,
  keyGenerator: ipKeyGenerator,
  message: 'Too many metadata requests. Please try again later.',
});

const healthCheck = (_req: unknown, res: Response) => res.status(200).json({ status: 'ok' });

const readinessCheck = async (_req: unknown, res: Response) => {
  try {
    await check_readiness(usersContainer);
    res.status(200).json({ status: 'ok' });
  } catch (error) {
    log_event('warn', 'readiness_failed', {
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(503).json({
      error: 'ServiceUnavailable',
      message: 'Service is not ready',
      requestId: get_request_id(res),
    });
  }
};

/**
 * @openapi
 * /api:
 *   get:
 *     summary: API liveness check
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: API is running
 */
router.get('/', healthCheck);

/**
 * @openapi
 * /api/health:
 *   get:
 *     summary: API liveness check
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: API is running
 */
router.get('/health', healthCheck);

/**
 * @openapi
 * /api/health/ready:
 *   get:
 *     summary: API readiness check
 *     description: Verifies that Cosmos DB can serve requests. App Service uses this path; `/api/health` remains a liveness check.
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: API and Cosmos DB are ready
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [status]
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 *       503:
 *         description: Cosmos DB is not reachable
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 */
router.get('/health/ready', readinessCheck);

/**
 * @openapi
 * /api/sign-up:
 *   post:
 *     summary: Register a new user or resend an OTP
 *     description: Creates the user atomically when the phone is new. If the phone already exists, the profile is left unchanged and a new OTP is sent. A failed OTP or SMS step removes a newly created user so the request can be retried.
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [user]
 *             properties:
 *               user:
 *                 $ref: '#/components/schemas/SignUpUser'
 *     responses:
 *       201:
 *         description: User registered or existing user reused; OTP sent
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 userId: { type: string }
 *       400:
 *         description: Invalid input or phone format
 *       429:
 *         description: Too many requests
 *         headers:
 *           Retry-After:
 *             description: Seconds to wait before retrying.
 *             schema: { type: integer }
 */
router.post(
  '/sign-up',
  authIpLimiter,
  validate({ body: signUpRequestSchema }),
  ...otpSendLimiters,
  catch_async(sign_up)
);

/**
 * @openapi
 * /api/sign-in:
 *   post:
 *     summary: Request an OTP for sign-in
 *     description: Returns the same response whether or not the phone exists. An OTP is sent only when the phone belongs to a user, which prevents account enumeration.
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone]
 *             properties:
 *               phone: { type: string, example: "+1234567890" }
 *     responses:
 *       200:
 *         description: Request accepted; an OTP is sent when the phone belongs to a user
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 phone: { type: string }
 *       429:
 *         description: Too many requests
 *         headers:
 *           Retry-After:
 *             description: Seconds to wait before retrying.
 *             schema: { type: integer }
 */
router.post(
  '/sign-in',
  authIpLimiter,
  validate({ body: signInRequestSchema }),
  catch_async(sing_in)
);

/**
 * @openapi
 * /api/verify-code:
 *   post:
 *     summary: Verify OTP and receive JWT
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone, otp]
 *             properties:
 *               phone: { type: string, example: "+1234567890" }
 *               otp: { type: string, example: "123456" }
 *     responses:
 *       200:
 *         description: Successfully authenticated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 token: { type: string }
 *                 user: { $ref: '#/components/schemas/User' }
 *       429:
 *         description: Too many requests
 *         headers:
 *           Retry-After:
 *             description: Seconds to wait before retrying.
 *             schema: { type: integer }
 */
router.post(
  '/verify-code',
  verifyCodeIpLimiter,
  validate({ body: verifyCodeRequestSchema }),
  verifyCodePhoneLimiter,
  catch_async(verify_code)
);

/**
 * @openapi
 * /api/verify-session:
 *   get:
 *     summary: Verify the current user session
 *     description: Checks the JWT signature, issuer, audience, expiry, and token version. Returns 200 with valid false when the token is invalid, expired, revoked, or missing required claims.
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Session status checked successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 valid:
 *                   type: boolean
 *                   example: true
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *                 token:
 *                   type: string
 *                   nullable: true
 *       401:
 *         description: Authorization header is missing or does not use the Bearer scheme.
 *       404:
 *         description: User associated with a valid token no longer exists.
 */
router.get('/verify-session', catch_async(verify_session));

/**
 * @openapi
 * /api/user-settings:
 *   patch:
 *     summary: Update user settings
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               settings: { $ref: '#/components/schemas/UserSettingsUpdate' }
 *     responses:
 *       200:
 *         description: Settings updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 settings: { $ref: '#/components/schemas/UserSettings' }
 *       400:
 *         description: Validation error
 */
router.patch(
  '/user-settings',
  verify_jwt,
  validate({ body: userSettingsRequestSchema }),
  catch_async(user_settings)
);

/**
 * @openapi
 * /api/generate-metadata:
 *   post:
 *     summary: Generate preview metadata for a URL
 *     description: Fetches metadata only for public HTTP and HTTPS URLs. Private, loopback, link-local, metadata, credential-bearing, and non-default-port URLs are rejected.
 *     tags: [Links]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [url]
 *             properties:
 *               url: { type: string, format: uri, example: "https://google.com" }
 *     responses:
 *       201:
 *         description: Metadata generated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/LinkMetadata' }
 *       400:
 *         description: Missing, malformed, or blocked URL
 *       401:
 *         description: Missing or invalid bearer token
 *       502:
 *         description: Upstream metadata fetch failed or redirected too many times
 *       504:
 *         description: Upstream metadata fetch timed out
 *       429:
 *         description: Too many requests
 *         headers:
 *           Retry-After:
 *             description: Seconds to wait before retrying.
 *             schema: { type: integer }
 */
router.post(
  '/generate-metadata',
  metadataIpLimiter,
  verify_jwt,
  validate({ body: metadataRequestSchema }),
  catch_async(metadata_generator)
);

/**
 * @openapi
 * /api/links:
 *   get:
 *     summary: Retrieve one page of user links
 *     description: Returns links newest first, scoped to the authenticated user's partition. Pass the returned continuationToken to fetch the next page; a null token means this was the last page.
 *     tags: [Links]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         required: false
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *         description: Maximum number of links in the page.
 *       - in: query
 *         name: continuationToken
 *         required: false
 *         schema: { type: string, maxLength: 4096 }
 *         description: Token from the previous page. Omit it to start from the newest link.
 *     responses:
 *       200:
 *         description: One page of links
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [count, links, continuationToken]
 *               properties:
 *                 count: { type: number, example: 20 }
 *                 links: { type: array, items: { $ref: '#/components/schemas/Link' } }
 *                 continuationToken:
 *                   type: string
 *                   nullable: true
 *                   description: Token for the next page, or null when this is the last page.
 *       400:
 *         description: Invalid limit or continuation token
 *       401:
 *         description: Missing or invalid bearer token
 *   post:
 *     summary: Create a new link
 *     tags: [Links]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [link]
 *             properties:
 *               link: { $ref: '#/components/schemas/LinkInput' }
 *     responses:
 *       201:
 *         description: Link created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 data: { $ref: '#/components/schemas/Link' }
 */
router.get('/links', verify_jwt, validate({ query: linksQuerySchema }), catch_async(get_links));

/**
 * @openapi
 * /api/links:
 *   post:
 *     summary: Create a new link
 *     description: Saves a new link for the authenticated user. The user's phone is automatically derived from the JWT.
 *     tags: [Links]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [link]
 *             properties:
 *               link:
 *                 $ref: '#/components/schemas/LinkInput'
 *     responses:
 *       201:
 *         description: Link saved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string, example: "Link saved successfully" }
 *                 data: { $ref: '#/components/schemas/Link' }
 *       401:
 *         description: Unauthorized - Valid JWT required
 *       400:
 *         description: Validation error
 */
router.post(
  '/links',
  verify_jwt,
  validate({ body: createLinkRequestSchema }),
  catch_async(create_link)
);

/**
 * @openapi
 * /api/links/{id}:
 *   patch:
 *     summary: Update an existing link
 *     tags: [Links]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               link: { $ref: '#/components/schemas/LinkUpdate' }
 *     responses:
 *       200:
 *         description: Link updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 data: { $ref: '#/components/schemas/Link' }
 *       400:
 *         description: Validation error
 *       404:
 *         description: Link not found
 *       409:
 *         description: The link changed since it was read; reload it and retry
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *   delete:
 *     summary: Delete a link
 *     tags: [Links]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Link deleted
 */
router.patch(
  '/links/:id',
  verify_jwt,
  validate({ body: updateLinkRequestSchema, params: linkIdParamSchema }),
  catch_async(update_link)
);

/**
 * @openapi
 * /api/links/{id}:
 *   delete:
 *     summary: Delete a specific link
 *     description: Permanently removes a link from the user's collection. Requires the link ID and valid authentication.
 *     tags: [Links]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The unique identifier of the link to delete
 *     responses:
 *       200:
 *         description: Link deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string, example: "Link deleted successfully" }
 *                 id: { type: string, example: "link_123" }
 *       400:
 *         description: Bad Request - Link ID missing in parameters
 *       401:
 *         description: Unauthorized - Valid JWT required
 */
router.delete(
  '/links/:id',
  verify_jwt,
  validate({ params: linkIdParamSchema }),
  catch_async(delete_link)
);

export default router;
