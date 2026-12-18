import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import createError from 'http-errors';
import appRouter from '../index';
import { global_error_handler, not_found_handler } from 'middleware/error-handler';
import { request_id } from 'middleware/request-id';
import userModel from 'models/user.model';
import linkModel from 'models/link.model';
import otpModel from 'models/otp.model';
import { sendSMS } from 'config/twilio';
import { JWT_AUDIENCE, JWT_ISSUER } from 'utils/auth-helpers';
import { resetRateLimits } from 'middleware/rate-limit';

const app = express();
app.use(request_id);
app.use(express.json());
app.use('/api', appRouter);
app.use(not_found_handler);
app.use(global_error_handler);

jest.mock('url-metadata', () => ({ __esModule: true, default: jest.fn() }));

jest.mock('models/user.model', () => ({
  __esModule: true,
  default: {
    findByPhone: jest.fn(),
    create: jest.fn(),
    createIfAbsent: jest.fn(),
    delete: jest.fn(),
    update_settings: jest.fn(),
  },
}));

jest.mock('models/otp.model', () => ({
  __esModule: true,
  default: {
    upsert: jest.fn(),
    delete: jest.fn(),
    findActiveByPhone: jest.fn(),
  },
}));

jest.mock('config/twilio', () => ({
  sendSMS: jest.fn(),
}));

jest.mock('models/link.model', () => ({
  __esModule: true,
  default: {
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    findAllByUser: jest.fn(),
  },
}));

const phone = '+1234567890';
const link = {
  url: 'https://example.com',
  title: 'Example',
  description: 'Description',
  image: 'https://example.com/image.png',
  author: 'Author',
  tags: ['example'],
};
const settings = {
  avatar: 'Ryker',
  fontSize: 16,
  notification: 'granted',
  appearance: 'light',
  language: 'en',
};
const user = {
  phone,
  email: 'user@example.com',
  name: 'Test User',
  settings,
};
const tokenFor = (version = 0) =>
  jwt.sign({ userId: 'user-1', phone, version }, process.env.JWT_SECRET!, {
    algorithm: 'HS256',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

describe('API routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetRateLimits();
    (userModel.findByPhone as jest.Mock).mockResolvedValue({
      id: 'user-1',
      phone,
      tokenVersion: 0,
    });
    (sendSMS as jest.Mock).mockResolvedValue(undefined);
  });

  it.each(['/api', '/api/health'])('returns a health response at %s', async (path) => {
    const response = await request(app).get(path);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns a JSON 404 with a request id for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: 'NotFound',
      message: 'Route not found',
      requestId: expect.any(String),
    });
    expect(response.headers['x-request-id']).toBe(response.body.requestId);
  });

  it('returns a stable 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/sign-in')
      .set('Content-Type', 'application/json')
      .send('{"phone":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'BadRequest',
      message: 'Malformed JSON request body',
      requestId: expect.any(String),
    });
  });

  it('protects the links collection with JWT authentication', async () => {
    const response = await request(app).get('/api/links');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: 'Unauthorized',
      message: 'Authentication required',
      requestId: expect.any(String),
    });
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('returns one page of links with a continuation token', async () => {
    (linkModel.findAllByUser as jest.Mock).mockResolvedValue({
      links: [{ ...link, id: 'link-1', userPhone: phone }],
      continuationToken: 'page-2',
    });

    const response = await request(app)
      .get('/api/links?limit=1')
      .set('Authorization', `Bearer ${tokenFor()}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ count: 1, continuationToken: 'page-2' });
    expect(response.body.links).toEqual([expect.objectContaining({ id: 'link-1' })]);
    expect(linkModel.findAllByUser).toHaveBeenCalledWith(phone, {
      limit: 1,
      continuationToken: undefined,
    });
  });

  it('forwards a URL-encoded continuation token from the query string', async () => {
    (linkModel.findAllByUser as jest.Mock).mockResolvedValue({
      links: [],
      continuationToken: null,
    });

    const response = await request(app)
      .get('/api/links?limit=2&continuationToken=abc%2B1%3D')
      .set('Authorization', `Bearer ${tokenFor()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ count: 0, links: [], continuationToken: null });
    expect(linkModel.findAllByUser).toHaveBeenCalledWith(phone, {
      limit: 2,
      continuationToken: 'abc+1=',
    });
  });

  it('rejects an out-of-range page size before hitting Cosmos', async () => {
    const response = await request(app)
      .get('/api/links?limit=101')
      .set('Authorization', `Bearer ${tokenFor()}`);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      requestId: expect.any(String),
      details: [{ path: 'limit' }],
    });
    expect(linkModel.findAllByUser).not.toHaveBeenCalled();
  });

  it('returns 409 when a link changed since it was read', async () => {
    (linkModel.update as jest.Mock).mockRejectedValue(
      createError(409, 'Link changed since it was read. Reload it and retry.')
    );

    const response = await request(app)
      .patch('/api/links/link-1')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ link: { title: 'Updated' } });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: 'Conflict',
      message: 'Link changed since it was read. Reload it and retry.',
      requestId: expect.any(String),
    });
  });

  it('rejects a blocked metadata URL through the real route and error handler', async () => {
    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ url: 'http://169.254.169.254/latest/meta-data' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'BadRequest',
      message: 'URL resolves to a blocked address',
      requestId: expect.any(String),
    });
  });

  it('returns 400 when the metadata body has no URL', async () => {
    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      message: 'Invalid request payload',
      details: [{ path: 'url' }],
    });
  });

  it('rejects server-owned sign-up fields', async () => {
    const response = await request(app)
      .post('/api/sign-up')
      .send({ user: { ...user, id: 'client-id' } });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      details: [{ path: 'user.id' }],
    });
    expect(userModel.createIfAbsent).not.toHaveBeenCalled();
  });

  it('returns the same sign-in response for unknown phones', async () => {
    (userModel.findByPhone as jest.Mock).mockResolvedValue(null);

    const response = await request(app).post('/api/sign-in').send({ phone });

    expect(response.status).toBe(200);
    expect(response.body.message).toContain('If this phone number is registered');
    expect(otpModel.upsert).not.toHaveBeenCalled();
    expect(sendSMS).not.toHaveBeenCalled();
  });

  it('does not consume OTP quotas for unknown sign-in phones', async () => {
    (userModel.findByPhone as jest.Mock).mockResolvedValue(null);

    for (let i = 0; i < 5; i += 1) {
      const response = await request(app).post('/api/sign-in').send({ phone });
      expect(response.status).toBe(200);
    }

    (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
      user: { id: 'user-1', ...user },
      created: false,
    });
    (otpModel.upsert as jest.Mock).mockResolvedValue({ id: 'otp-1', otp: '123456' });

    const signUp = await request(app).post('/api/sign-up').send({ user });
    expect(signUp.status).toBe(201);
  });

  it('returns 429 with Retry-After when OTP sends are inside the cooldown', async () => {
    (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
      user: { id: 'user-1', ...user },
      created: false,
    });
    (otpModel.upsert as jest.Mock).mockResolvedValue({ id: 'otp-1', otp: '123456' });

    const first = await request(app).post('/api/sign-up').send({ user });
    const second = await request(app).post('/api/sign-in').send({ phone });

    expect(first.status).toBe(201);
    expect(second.status).toBe(429);
    expect(second.headers['retry-after']).toBeDefined();
    expect(second.body).toMatchObject({ error: 'TooManyRequests' });
  });

  it('enforces the per-phone daily OTP cap', async () => {
    const now = Date.now();
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(now);

    try {
      (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
        user: { id: 'user-1', ...user },
        created: false,
      });
      (otpModel.upsert as jest.Mock).mockResolvedValue({ id: 'otp-1', otp: '123456' });

      for (let i = 0; i < 5; i += 1) {
        nowSpy.mockReturnValue(now + i * 61_000);
        const response =
          i % 2 === 0
            ? await request(app).post('/api/sign-up').send({ user })
            : await request(app).post('/api/sign-in').send({ phone });
        expect(response.status).toBe(i % 2 === 0 ? 201 : 200);
      }

      nowSpy.mockReturnValue(now + 5 * 61_000);
      const limited = await request(app).post('/api/sign-in').send({ phone });

      expect(limited.status).toBe(429);
      expect(limited.body.message).toContain('Daily');
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('returns 429 after repeated failed verification attempts for a phone', async () => {
    (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue(undefined);

    for (let i = 0; i < 10; i += 1) {
      const response = await request(app).post('/api/verify-code').send({ phone, otp: '123456' });
      expect(response.status).toBe(401);
    }

    const limited = await request(app).post('/api/verify-code').send({ phone, otp: '123456' });

    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('returns 429 after too many failed verification attempts from one IP', async () => {
    (otpModel.findActiveByPhone as jest.Mock).mockResolvedValue(undefined);

    for (let i = 0; i < 30; i += 1) {
      const response = await request(app)
        .post('/api/verify-code')
        .send({ phone: `+1555001${String(i).padStart(4, '0')}`, otp: '123456' });
      expect(response.status).toBe(401);
    }

    const limited = await request(app)
      .post('/api/verify-code')
      .send({ phone: '+15550010030', otp: '123456' });

    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('returns 429 after too many authentication requests from one IP', async () => {
    (userModel.findByPhone as jest.Mock).mockResolvedValue(null);

    for (let i = 0; i < 20; i += 1) {
      const response = await request(app)
        .post('/api/sign-in')
        .send({ phone: `+1555000${String(i).padStart(4, '0')}` });
      expect(response.status).toBe(200);
    }

    const limited = await request(app).post('/api/sign-in').send({ phone: '+15550000020' });

    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('resends an OTP for an existing phone without returning 409', async () => {
    (userModel.createIfAbsent as jest.Mock).mockResolvedValue({
      user: { id: 'user-1', ...user },
      created: false,
    });
    (otpModel.upsert as jest.Mock).mockResolvedValue({ id: 'otp-1', otp: '123456' });

    const response = await request(app).post('/api/sign-up').send({ user });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ userId: 'user-1' });
    expect(sendSMS).toHaveBeenCalledWith(phone, expect.stringContaining('123456'));
    expect(userModel.delete).not.toHaveBeenCalled();
  });

  it('rejects invalid user settings', async () => {
    const response = await request(app)
      .patch('/api/user-settings')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ settings: { appearance: 'blue' } });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      details: [{ path: 'settings.appearance' }],
    });
    expect(userModel.update_settings).not.toHaveBeenCalled();
  });

  it('strips unknown link fields before creating a link', async () => {
    (linkModel.create as jest.Mock).mockResolvedValue({
      ...link,
      id: 'link-1',
      userPhone: phone,
    });

    const response = await request(app)
      .post('/api/links')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ link: { ...link, extra: true } });

    expect(response.status).toBe(201);
    expect(linkModel.create).toHaveBeenCalledWith({ ...link, userPhone: phone });
  });

  it('rejects server-owned link fields', async () => {
    const response = await request(app)
      .post('/api/links')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ link: { ...link, id: 'client-id' } });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      details: [{ path: 'link.id' }],
    });
    expect(linkModel.create).not.toHaveBeenCalled();
  });

  it('rejects invalid link updates', async () => {
    const response = await request(app)
      .patch('/api/links/link-1')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ link: { url: 'not-a-url' } });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      details: [{ path: 'link.url' }],
    });
    expect(linkModel.update).not.toHaveBeenCalled();
  });

  it('returns 400 when the create-link body has no link', async () => {
    const response = await request(app)
      .post('/api/links')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      requestId: expect.any(String),
      details: [{ path: 'link' }],
    });
    expect(linkModel.create).not.toHaveBeenCalled();
  });

  it('returns 400 when the update-link body has no link', async () => {
    const response = await request(app)
      .patch('/api/links/link-1')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      requestId: expect.any(String),
      details: [{ path: 'link' }],
    });
    expect(linkModel.update).not.toHaveBeenCalled();
  });

  it('returns 400 when the user-settings body has no settings', async () => {
    const response = await request(app)
      .patch('/api/user-settings')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: 'ValidationError',
      requestId: expect.any(String),
      details: [{ path: 'settings' }],
    });
    expect(userModel.update_settings).not.toHaveBeenCalled();
  });

  it('returns 404 when a link update targets a missing record', async () => {
    (linkModel.update as jest.Mock).mockRejectedValue(createError(404, 'Link not found'));

    const response = await request(app)
      .patch('/api/links/missing-link')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ link: { title: 'Updated' } });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: 'NotFound',
      message: 'Link not found',
      requestId: expect.any(String),
    });
  });

  it('returns 404 when user settings are updated for a missing user', async () => {
    (userModel.findByPhone as jest.Mock)
      .mockResolvedValueOnce({ id: 'user-1', phone, tokenVersion: 0 })
      .mockResolvedValueOnce(null);

    const response = await request(app)
      .patch('/api/user-settings')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ settings: { appearance: 'dark' } });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: 'NotFound',
      message: 'User not found',
      requestId: expect.any(String),
    });
  });

  it('rejects a token without the expected issuer and audience', async () => {
    const token = jwt.sign({ userId: 'user-1', phone, version: 0 }, process.env.JWT_SECRET!);

    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'https://example.com' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: 'Unauthorized',
      message: 'Invalid or expired token',
      requestId: expect.any(String),
    });
  });

  it('rejects a token signed with a disallowed algorithm', async () => {
    const token = jwt.sign({ userId: 'user-1', phone, version: 0 }, process.env.JWT_SECRET!, {
      algorithm: 'HS384',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'https://example.com' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: 'Unauthorized',
      message: 'Invalid or expired token',
      requestId: expect.any(String),
    });
  });

  it('rejects a token whose version was revoked', async () => {
    (userModel.findByPhone as jest.Mock).mockResolvedValue({
      id: 'user-1',
      phone,
      tokenVersion: 1,
    });

    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${tokenFor(0)}`)
      .send({ url: 'https://example.com' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: 'Unauthorized',
      message: 'Invalid or expired token',
      requestId: expect.any(String),
    });
  });
});
