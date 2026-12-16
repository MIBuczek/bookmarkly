import express from 'express';
import request from 'supertest';
import appRouter from '../index';

const app = express();
app.use('/api', appRouter);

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
});
