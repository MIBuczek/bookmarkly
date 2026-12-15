import { Router } from 'express';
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

const router = Router();

/**
 * @openapi
 * /api/sign-up:
 *   post:
 *     summary: Register a new user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone, name, email]
 *             properties:
 *               phone: { type: string, example: "+1234567890" }
 *               name: { type: string, example: "John Doe" }
 *               email: { type: string, example: "john@example.com" }
 *     responses:
 *       201:
 *         description: User registered, OTP sent
 *       400:
 *         description: Invalid input or phone format
 *       409:
 *         description: User already exists
 */
router.post('/sign-up', catch_async(sign_up));

/**
 * @openapi
 * /api/sign-in:
 *   post:
 *     summary: Request an OTP for sign-in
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
 *         description: OTP sent successfully
 *       401:
 *         description: Invalid phone number (user not found)
 */
router.post('/sign-in', catch_async(sing_in));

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
 *                 token: { type: string }
 *                 user: { $ref: '#/components/schemas/User' }
 */
router.post('/verify-code', catch_async(verify_code));

/**
 * @openapi
 * /api/verify-session:
 *   get:
 *     summary: Verify the current user session
 *     description: Checks if the provided JWT token in the Authorization header is valid and hasn't expired.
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
 *       401:
 *         description: Token is missing or invalid.
 *       404:
 *         description: User associated with the token no longer exists.
 */
router.get('/verify-session', catch_async(verify_session));

/**
 * @openapi
 * /api/user-settings:
 *   post:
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
 *               settings: { $ref: '#/components/schemas/UserSettings' }
 *     responses:
 *       200:
 *         description: Settings updated successfully
 */
router.patch('/user-settings', verify_jwt, catch_async(user_settings));

/**
 * @openapi
 * /api/generate-metadata:
 *   post:
 *     summary: Generate preview metadata for a URL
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
 *               url: { type: string, example: "https://google.com" }
 *     responses:
 *       201:
 *         description: Metadata generated
 */
router.post('/generate-metadata', verify_jwt, catch_async(metadata_generator));

/**
 * @openapi
 * /api/links:
 *   get:
 *     summary: Retrieve all user links
 *     tags: [Links]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of links
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count: { type: number }
 *                 links: { type: array, items: { $ref: '#/components/schemas/Link' } }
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
 */
router.get('/links', verify_jwt, catch_async(get_links));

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
 *       404:
 *         description: Link data missing in request body
 */
router.post('/links', verify_jwt, catch_async(create_link));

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
 *               link: { type: object }
 *     responses:
 *       200:
 *         description: Link updated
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
router.patch('/links/:id', verify_jwt, catch_async(update_link));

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
router.delete('/links/:id', verify_jwt, catch_async(delete_link));

export default router;
