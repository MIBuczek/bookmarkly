import { hash_user_id, log_error, log_event, redact } from 'utils/log';

describe('log utilities', () => {
  let stdout: jest.SpyInstance;
  let stderr: jest.SpyInstance;

  beforeEach(() => {
    stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const written = (spy: jest.SpyInstance): Record<string, unknown> =>
    JSON.parse(String(spy.mock.calls[0][0]));

  it('writes one JSON object per line to stdout', () => {
    log_event('info', 'server_started', { port: 3000 });

    const entry = written(stdout);

    expect(entry).toMatchObject({ level: 'info', event: 'server_started', port: 3000 });
    expect(typeof entry.time).toBe('string');
    expect(String(stdout.mock.calls[0][0]).endsWith('\n')).toBe(true);
  });

  it('sends error level entries to stderr', () => {
    log_event('error', 'boom');

    expect(stderr).toHaveBeenCalledTimes(1);
    expect(stdout).not.toHaveBeenCalled();
  });

  it('redacts credentials and OTPs by key', () => {
    expect(
      redact({
        authorization: 'Bearer abc',
        cookie: 'session=1',
        otp: '123456',
        password: 'hunter2',
        token: 'jwt',
        apiKey: 'key',
        twilioAuthToken: 'secret',
        route: '/api/links',
      })
    ).toEqual({
      authorization: '[redacted]',
      cookie: '[redacted]',
      otp: '[redacted]',
      password: '[redacted]',
      token: '[redacted]',
      apiKey: '[redacted]',
      twilioAuthToken: '[redacted]',
      route: '/api/links',
    });
  });

  it('replaces phone numbers with a stable hash', () => {
    const hashed = redact({ phone: '+48123123123', userPhone: '+48123123123' });

    expect(hashed.phone).toBe(hash_user_id('+48123123123'));
    expect(hashed.userPhone).toBe(hashed.phone);
    expect(hashed.phone).not.toContain('48123123123');
  });

  it('hashes deterministically and distinguishes users', () => {
    expect(hash_user_id('+48123123123')).toBe(hash_user_id('+48123123123'));
    expect(hash_user_id('+48123123123')).not.toBe(hash_user_id('+48999999999'));
    expect(hash_user_id(undefined)).toBeUndefined();
  });

  it('serializes errors without dropping the stack', () => {
    const error = new TypeError('bad input');

    log_error('request_failed', error, { requestId: 'req-1' });

    const entry = written(stderr);

    expect(entry).toMatchObject({
      level: 'error',
      event: 'request_failed',
      requestId: 'req-1',
      error: { name: 'TypeError', message: 'bad input' },
    });
    expect((entry.error as Record<string, unknown>).stack).toEqual(expect.any(String));
  });

  it('serializes non-Error values', () => {
    log_error('request_failed', 'plain failure');

    expect(written(stderr).error).toEqual({ value: 'plain failure' });
  });
});
