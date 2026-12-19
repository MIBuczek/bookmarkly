import express from 'express';
import request from 'supertest';
import { request_id } from 'middleware/request-id';
import { request_logger } from 'middleware/request-logger';
import { hash_user_id } from 'utils/log';

type TLogEntry = Record<string, unknown>;

const build_app = (): express.Express => {
  const app = express();

  app.use(request_id);
  app.use(request_logger);
  app.use((req, _res, next) => {
    (req as express.Request & { jwt_encoded?: { phone?: string } }).jwt_encoded = {
      phone: '+48123123123',
    };
    next();
  });
  app.get('/items/:id', (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.get('/broken', () => {
    throw new Error('boom');
  });
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ ok: false, error: String(err) });
    }
  );

  return app;
};

const entries = (spy: jest.SpyInstance): TLogEntry[] =>
  spy.mock.calls.map((call) => JSON.parse(String(call[0])));

/** `finish` is emitted after the client response resolves, so poll for the line. */
const wait_for_entry = async (spy: jest.SpyInstance, count = 1): Promise<TLogEntry[]> => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (spy.mock.calls.length >= count) return entries(spy);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  throw new Error(`expected ${count} log line(s), received ${spy.mock.calls.length}`);
};

describe('request_logger', () => {
  let stdout: jest.SpyInstance;
  let stderr: jest.SpyInstance;

  beforeEach(() => {
    stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs method, route template, status, latency, and the request id', async () => {
    const response = await request(build_app()).get('/items/42').set('X-Request-Id', 'req-42');
    const [entry] = await wait_for_entry(stdout);

    expect(entry).toMatchObject({
      level: 'info',
      event: 'request',
      requestId: 'req-42',
      method: 'GET',
      route: '/items/:id',
      status: 200,
    });
    expect(entry.durationMs).toEqual(expect.any(Number));
    expect(response.headers['x-request-id']).toBe('req-42');
  });

  it('logs the hashed user id instead of the phone number', async () => {
    await request(build_app()).get('/items/1');
    const [entry] = await wait_for_entry(stdout);

    expect(entry.userId).toBe(hash_user_id('+48123123123'));
    expect(JSON.stringify(entry)).not.toContain('48123123123');
  });

  it('logs client errors as warnings', async () => {
    await request(build_app()).get('/missing');
    const [entry] = await wait_for_entry(stdout);

    expect(entry).toMatchObject({ level: 'warn', status: 404, route: '/missing' });
  });

  it('logs server errors as errors on stderr', async () => {
    await request(build_app()).get('/broken');
    const [entry] = await wait_for_entry(stderr);

    expect(entry).toMatchObject({ level: 'error', status: 500, route: '/broken' });
  });
});
