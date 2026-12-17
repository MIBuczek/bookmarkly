import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import appRouter from '../index';
import { global_error_handler } from 'middleware/error-handler';
import userModel from 'models/user.model';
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
  },
}));

const phone = '+1234567890';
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
    expect(response.body).toEqual({
      error: 'BadRequestError',
      message: 'URL is required',
    });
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
