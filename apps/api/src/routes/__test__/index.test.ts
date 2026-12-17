import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import appRouter from '../index';
import { global_error_handler } from 'middleware/error-handler';
import userModel from 'models/user.model';
import linkModel from 'models/link.model';
import otpModel from 'models/otp.model';
import { sendSMS } from 'config/twilio';
import { JWT_AUDIENCE, JWT_ISSUER } from 'utils/auth-helpers';

const app = express();
app.use(express.json());
app.use('/api', appRouter);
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

  it('protects the links collection with JWT authentication', async () => {
    const response = await request(app).get('/api/links');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Authentication required' });
  });

  it('rejects a blocked metadata URL through the real route and error handler', async () => {
    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${tokenFor()}`)
      .send({ url: 'http://169.254.169.254/latest/meta-data' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'BadRequestError',
      message: 'URL resolves to a blocked address',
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

  it('rejects a token without the expected issuer and audience', async () => {
    const token = jwt.sign({ userId: 'user-1', phone, version: 0 }, process.env.JWT_SECRET!);

    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'https://example.com' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Invalid or expired token' });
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
    expect(response.body).toEqual({ message: 'Invalid or expired token' });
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
    expect(response.body).toEqual({ message: 'Invalid or expired token' });
  });
});
