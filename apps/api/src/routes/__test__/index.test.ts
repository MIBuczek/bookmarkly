import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import appRouter from '../index';
import { global_error_handler } from 'middleware/error-handler';

const app = express();
app.use(express.json());
app.use('/api', appRouter);
app.use(global_error_handler);

jest.mock('url-metadata', () => ({ __esModule: true, default: jest.fn() }));

describe('API routes', () => {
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
    const token = jwt.sign({ userId: 'user-1', phone: '+1234567890' }, process.env.JWT_SECRET!);

    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'http://169.254.169.254/latest/meta-data' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'BadRequestError',
      message: 'URL resolves to a blocked address',
    });
  });

  it('returns 400 when the metadata body has no URL', async () => {
    const token = jwt.sign({ userId: 'user-1', phone: '+1234567890' }, process.env.JWT_SECRET!);

    const response = await request(app)
      .post('/api/generate-metadata')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'BadRequestError',
      message: 'URL is required',
    });
  });
});
