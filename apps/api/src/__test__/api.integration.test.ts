/**
 * End-to-end tests through the real Express stack.
 *
 * Only the two outbound clients are replaced: Cosmos DB uses the deterministic
 * in-memory container (which enforces partition scoping and ETag preconditions) and
 * Twilio and url-metadata are stubbed. Everything else — routing, validation, rate
 * limits, models, error handling — runs as it does in production.
 */
import request from 'supertest';
import url_metadata from 'url-metadata';
import { create_app } from 'app';
import { linksContainer, otpContainer, usersContainer } from 'config/cosmo';
import { sendSMS } from 'config/twilio';
import userModel from 'models/user.model';
import { resetRateLimits } from 'middleware/rate-limit';
import type { InMemoryContainer } from './support/in-memory-cosmos';

jest.mock('config/cosmo', () => {
  const { InMemoryContainer } = jest.requireActual(
    './support/in-memory-cosmos'
  ) as typeof import('./support/in-memory-cosmos');

  return {
    usersContainer: new InMemoryContainer('/phone'),
    otpContainer: new InMemoryContainer('/phone'),
    linksContainer: new InMemoryContainer('/userPhone'),
    createDatabaseAndContainer: jest.fn(),
  };
});

jest.mock('config/twilio', () => ({ sendSMS: jest.fn() }));

jest.mock('url-metadata', () => ({ __esModule: true, default: jest.fn() }));

const app = create_app();
const users = usersContainer as unknown as InMemoryContainer;
const otps = otpContainer as unknown as InMemoryContainer;
const links = linksContainer as unknown as InMemoryContainer;

const settings = {
  avatar: 'Ryker',
  fontSize: 16,
  notification: 'granted',
  appearance: 'light',
  language: 'en',
};

const user_for = (phone: string) => ({
  phone,
  email: `user-${phone.replace(/\D/g, '')}@example.com`,
  name: 'Test User',
  settings,
});

const link_for = (url: string, title: string) => ({
  url,
  title,
  description: 'A saved link',
  image: 'https://example.com/image.png',
  author: 'Author',
  tags: ['example'],
});

const last_otp = (): string => {
  const call = (sendSMS as jest.Mock).mock.calls.at(-1);
  const match = /(\d{6})/.exec(String(call?.[1]));

  if (!match) {
    throw new Error('No OTP found in the last SMS');
  }

  return match[1];
};

const register_user = async (phone: string): Promise<{ token: string; userId: string }> => {
  const signUp = await request(app)
    .post('/api/sign-up')
    .send({ user: user_for(phone) });
  expect(signUp.status).toBe(201);

  resetRateLimits();

  const verify = await request(app).post('/api/verify-code').send({ phone, otp: last_otp() });
  expect(verify.status).toBe(200);

  resetRateLimits();

  return { token: verify.body.token, userId: verify.body.user.id };
};

const seed_link = async (userPhone: string, id: string, createdAt: string) => {
  await links.items.create({
    id,
    userPhone,
    url: `https://example.com/${id}`,
    title: id,
    tags: [],
    read: false,
    createdAt,
  });
};

describe('API integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    users.reset();
    otps.reset();
    links.reset();
    resetRateLimits();
    (sendSMS as jest.Mock).mockResolvedValue(undefined);
  });

  describe('protocol handling', () => {
    it('serves the health endpoint', async () => {
      const response = await request(app).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'ok' });
    });

    it('sets security headers and hides the server technology', async () => {
      const response = await request(app).get('/api/health');

      expect(response.headers['x-powered-by']).toBeUndefined();
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['referrer-policy']).toBe('no-referrer');
      expect(response.headers['strict-transport-security']).toContain('max-age=15552000');
      expect(response.headers['content-security-policy']).toContain("default-src 'self'");
    });

    it('does not send CORS headers when no origins are allowed', async () => {
      const response = await request(app).get('/api/health').set('Origin', 'https://app.example');

      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('serves Swagger UI with a CSP that allows its inline assets', async () => {
      const docs_app = create_app({
        swaggerSpec: {
          openapi: '3.0.0',
          info: { title: 'Bookmarkly API', version: '1.0.0' },
          paths: {},
        },
        logging: false,
      });

      const response = await request(docs_app).get('/api-docs/');

      expect(response.status).toBe(200);
      expect(response.text).toContain('swagger-ui');
      expect(response.headers['content-security-policy']).toContain("'unsafe-inline'");
    });

    it('reports readiness when Cosmos is reachable', async () => {
      const response = await request(app).get('/api/health/ready');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'ok' });
    });

    it('reports unready when Cosmos is unavailable and recovers', async () => {
      users.setReadError(new Error('Cosmos unavailable'));

      const unavailable = await request(app).get('/api/health/ready');

      expect(unavailable.status).toBe(503);
      expect(unavailable.body).toEqual({
        error: 'ServiceUnavailable',
        message: 'Service is not ready',
        requestId: unavailable.headers['x-request-id'],
      });

      const liveness = await request(app).get('/api/health');
      expect(liveness.status).toBe(200);

      users.setReadError(undefined);

      const recovered = await request(app).get('/api/health/ready');
      expect(recovered.status).toBe(200);
      expect(recovered.body).toEqual({ status: 'ok' });
    });

    it('returns a JSON 404 whose body carries the request id header', async () => {
      const response = await request(app).get('/api/does-not-exist');

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: 'NotFound',
        message: 'Route not found',
        requestId: response.headers['x-request-id'],
      });
    });

    it('rejects malformed JSON before it reaches a controller', async () => {
      const response = await request(app)
        .post('/api/sign-in')
        .set('Content-Type', 'application/json')
        .send('{"phone":');

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: 'BadRequest', requestId: expect.any(String) });
      expect(sendSMS).not.toHaveBeenCalled();
    });

    it('rejects a body above the JSON size limit', async () => {
      const response = await request(app)
        .post('/api/sign-in')
        .send({ phone: '+15550001111', padding: 'x'.repeat(200_000) });

      expect(response.status).toBe(413);
      expect(response.body).toMatchObject({
        error: 'PayloadTooLarge',
        requestId: expect.any(String),
      });
    });

    it('writes a structured JSON request log with the request id', async () => {
      const stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
      const logged_app = create_app({ logging: true });

      try {
        const response = await request(logged_app).get('/api/health');

        let entry: Record<string, unknown> | undefined;

        for (let attempt = 0; attempt < 50 && !entry; attempt += 1) {
          const line = stdout.mock.calls
            .map((call) => String(call[0]))
            .find((candidate) => candidate.includes('"event":"request"'));
          entry = line ? JSON.parse(line) : undefined;

          if (!entry) await new Promise((resolve) => setTimeout(resolve, 10));
        }

        expect(entry).toMatchObject({
          level: 'info',
          event: 'request',
          method: 'GET',
          route: '/api/health',
          status: 200,
          requestId: response.headers['x-request-id'],
        });
        expect(JSON.stringify(entry)).not.toMatch(/authorization|cookie|otp/i);
      } finally {
        stdout.mockRestore();
      }
    });

    it('keeps the request id unique per request', async () => {
      const first = await request(app).get('/api/health');
      const second = await request(app).get('/api/health');

      expect(first.headers['x-request-id']).not.toBe(second.headers['x-request-id']);
    });
  });

  describe('sign-up and verification', () => {
    const phone = '+15550002001';

    it('creates one user per phone and resends an OTP on repeat sign-up', async () => {
      const first = await request(app)
        .post('/api/sign-up')
        .send({ user: user_for(phone) });
      expect(first.status).toBe(201);
      resetRateLimits();

      const second = await request(app)
        .post('/api/sign-up')
        .send({ user: user_for(phone) });

      expect(second.status).toBe(201);
      expect(second.body.userId).toBe(phone);
      expect(users.count(phone)).toBe(1);
      expect(users.get(phone, phone)).toMatchObject({ id: phone, phone });
      expect(sendSMS).toHaveBeenCalledTimes(2);
    });

    it('rejects a wrong OTP and issues a token for the right one', async () => {
      await request(app)
        .post('/api/sign-up')
        .send({ user: user_for(phone) });
      const otp = last_otp();
      const wrong = otp === '000000' ? '111111' : '000000';
      resetRateLimits();

      const rejected = await request(app).post('/api/verify-code').send({ phone, otp: wrong });

      expect(rejected.status).toBe(401);
      expect(rejected.body.message).toContain('attempts remaining');

      const accepted = await request(app).post('/api/verify-code').send({ phone, otp });

      expect(accepted.status).toBe(200);
      expect(accepted.body.user.id).toBe(phone);

      const session = await request(app)
        .get('/api/verify-session')
        .set('Authorization', `Bearer ${accepted.body.token}`);

      expect(session.status).toBe(200);
      expect(session.body).toMatchObject({ valid: true, user: { id: phone } });
    });

    it('does not reveal whether a phone is registered on sign-in', async () => {
      const known = await request(app).post('/api/sign-in').send({ phone });
      resetRateLimits();
      const unknown = await request(app).post('/api/sign-in').send({ phone: '+15550002999' });

      expect(known.status).toBe(200);
      expect(unknown.status).toBe(200);
      expect(known.body.message).toBe(unknown.body.message);
      expect(known.body.phone).toBe(phone);
      expect(unknown.body.phone).toBe('+15550002999');
    });

    it('rate-limits repeated sign-in attempts from one IP', async () => {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const response = await request(app)
          .post('/api/sign-in')
          .send({ phone: `+1555000${String(3000 + attempt)}` });
        expect(response.status).toBe(200);
      }

      const limited = await request(app).post('/api/sign-in').send({ phone: '+15550003999' });

      expect(limited.status).toBe(429);
      expect(limited.headers['retry-after']).toBeDefined();
      expect(limited.body).toMatchObject({
        error: 'TooManyRequests',
        requestId: expect.any(String),
      });
    });
  });

  describe('links', () => {
    const phone = '+15550003001';
    const other_phone = '+15550003002';

    it('creates, lists, updates and deletes a link for the authenticated user', async () => {
      const { token } = await register_user(phone);

      const created = await request(app)
        .post('/api/links')
        .set('Authorization', `Bearer ${token}`)
        .send({ link: link_for('https://example.com/one', 'First') });

      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({ title: 'First', userPhone: phone });

      const linkId = created.body.data.id as string;
      expect(links.get(linkId, phone)).toMatchObject({ userPhone: phone });

      const listed = await request(app).get('/api/links').set('Authorization', `Bearer ${token}`);
      expect(listed.status).toBe(200);
      expect(listed.body).toMatchObject({ count: 1, continuationToken: null });

      const updated = await request(app)
        .patch(`/api/links/${linkId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ link: { title: 'Renamed' } });

      expect(updated.status).toBe(200);
      expect(updated.body.data.title).toBe('Renamed');
      expect(links.get(linkId, phone)?.title).toBe('Renamed');

      const deleted = await request(app)
        .delete(`/api/links/${linkId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(deleted.status).toBe(200);
      expect(links.get(linkId, phone)).toBeUndefined();
    });

    it('pages newest first and ends with a null continuation token', async () => {
      const { token } = await register_user(phone);
      await seed_link(phone, 'link-a', '2024-01-01T00:00:00.000Z');
      await seed_link(phone, 'link-b', '2024-01-02T00:00:00.000Z');
      await seed_link(phone, 'link-c', '2024-01-03T00:00:00.000Z');

      const first = await request(app)
        .get('/api/links?limit=2')
        .set('Authorization', `Bearer ${token}`);

      expect(first.status).toBe(200);
      expect(first.body.count).toBe(2);
      expect(first.body.links.map((link: { id: string }) => link.id)).toEqual(['link-c', 'link-b']);
      expect(first.body.continuationToken).toEqual(expect.any(String));

      const second = await request(app)
        .get(
          `/api/links?limit=2&continuationToken=${encodeURIComponent(first.body.continuationToken)}`
        )
        .set('Authorization', `Bearer ${token}`);

      expect(second.status).toBe(200);
      expect(second.body.count).toBe(1);
      expect(second.body.links.map((link: { id: string }) => link.id)).toEqual(['link-a']);
      expect(second.body.continuationToken).toBeNull();
    });

    it('only returns links from the authenticated user partition', async () => {
      const owner = await register_user(phone);
      const stranger = await register_user(other_phone);
      await seed_link(phone, 'owner-link', '2024-01-01T00:00:00.000Z');
      await seed_link(other_phone, 'stranger-link', '2024-01-02T00:00:00.000Z');

      const ownerList = await request(app)
        .get('/api/links')
        .set('Authorization', `Bearer ${owner.token}`);
      const strangerList = await request(app)
        .get('/api/links')
        .set('Authorization', `Bearer ${stranger.token}`);

      expect(ownerList.body.links.map((link: { id: string }) => link.id)).toEqual(['owner-link']);
      expect(strangerList.body.links.map((link: { id: string }) => link.id)).toEqual([
        'stranger-link',
      ]);
    });

    it('returns 409 when another writer changed the link first', async () => {
      const { token } = await register_user(phone);
      await seed_link(phone, 'contended', '2024-01-01T00:00:00.000Z');
      links.beforeReplace = () => links.touch('contended', phone);

      const response = await request(app)
        .patch('/api/links/contended')
        .set('Authorization', `Bearer ${token}`)
        .send({ link: { title: 'Renamed' } });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: 'Conflict',
        message: 'Link changed since it was read. Reload it and retry.',
        requestId: expect.any(String),
      });
    });

    it('returns 404 for a link that does not exist', async () => {
      const { token } = await register_user(phone);

      const response = await request(app)
        .delete('/api/links/missing-link')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: 'NotFound' });
    });

    it('rejects a token whose version was revoked', async () => {
      const { token } = await register_user(phone);
      await userModel.revokeTokens(phone, phone);

      const response = await request(app).get('/api/links').set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({ error: 'Unauthorized' });
    });

    it('rejects unknown and server-owned fields before writing', async () => {
      const { token } = await register_user(phone);

      const response = await request(app)
        .post('/api/links')
        .set('Authorization', `Bearer ${token}`)
        .send({
          link: { ...link_for('https://example.com/two', 'Second'), userPhone: '+19999999999' },
        });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: 'ValidationError',
        details: [{ path: 'link.userPhone' }],
      });
      expect(links.count(phone)).toBe(0);
    });
  });

  describe('user settings', () => {
    const phone = '+15550004001';

    it('merges settings and persists them in the user document', async () => {
      const { token } = await register_user(phone);

      const response = await request(app)
        .patch('/api/user-settings')
        .set('Authorization', `Bearer ${token}`)
        .send({ settings: { appearance: 'dark' } });

      expect(response.status).toBe(200);
      expect(response.body.settings).toMatchObject({ appearance: 'dark', language: 'en' });
      expect(users.get(phone, phone)?.settings).toMatchObject({
        appearance: 'dark',
        language: 'en',
      });
    });

    it('returns 409 when another writer changed the settings first', async () => {
      const { token } = await register_user(phone);
      users.beforeReplace = () => users.touch(phone, phone);

      const response = await request(app)
        .patch('/api/user-settings')
        .set('Authorization', `Bearer ${token}`)
        .send({ settings: { appearance: 'dark' } });

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        error: 'Conflict',
        message: 'Settings changed since they were read. Reload them and retry.',
      });
    });
  });

  describe('metadata fetching', () => {
    const phone = '+15550005001';
    const publicUrl = 'https://93.184.216.34/';

    it('returns modeled metadata for a public URL', async () => {
      const { token } = await register_user(phone);
      (url_metadata as unknown as jest.Mock).mockResolvedValue({
        url: publicUrl,
        title: 'Example',
        description: 'Example description',
        author: 'Example author',
        image: 'https://93.184.216.34/image.png',
        keywords: 'example, test',
      });

      const response = await request(app)
        .post('/api/generate-metadata')
        .set('Authorization', `Bearer ${token}`)
        .send({ url: publicUrl });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({ title: 'Example', keywords: ['example', 'test'] });
      expect(url_metadata).toHaveBeenCalledWith(publicUrl, expect.any(Object));
    });

    it('rate-limits metadata requests from one IP', async () => {
      const { token } = await register_user(phone);

      for (let attempt = 0; attempt < 30; attempt += 1) {
        const response = await request(app)
          .post('/api/generate-metadata')
          .set('Authorization', `Bearer ${token}`)
          .send({ url: 'http://127.0.0.1/' });
        expect(response.status).toBe(400);
      }

      const limited = await request(app)
        .post('/api/generate-metadata')
        .set('Authorization', `Bearer ${token}`)
        .send({ url: 'http://127.0.0.1/' });

      expect(limited.status).toBe(429);
      expect(limited.headers['retry-after']).toBeDefined();
      expect(limited.body).toMatchObject({
        error: 'TooManyRequests',
        requestId: expect.any(String),
      });
    });

    it.each([
      ['http://127.0.0.1/admin', 'URL resolves to a blocked address'],
      ['http://169.254.169.254/latest/meta-data', 'URL resolves to a blocked address'],
      ['http://10.0.0.1/', 'URL resolves to a blocked address'],
      ['http://localhost/', 'URL host is not allowed'],
      ['http://metadata.google.internal/', 'URL host is not allowed'],
      ['file:///etc/passwd', 'Only HTTP and HTTPS URLs are supported'],
      ['https://user:pass@example.com/', 'URL credentials are not allowed'],
      ['https://example.com:8443/', 'Only default HTTP and HTTPS ports are allowed'],
    ])('blocks %s', async (blockedUrl, message) => {
      const { token } = await register_user(phone);

      const response = await request(app)
        .post('/api/generate-metadata')
        .set('Authorization', `Bearer ${token}`)
        .send({ url: blockedUrl });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: 'BadRequest', message });
      expect(url_metadata).not.toHaveBeenCalled();
    });
  });
});
