import { parse_env } from '../env';

const valid_env = {
  NODE_ENV: 'test',
  COSMOS_ENDPOINT: 'https://example.documents.azure.com:443/',
  COSMOS_KEY: 'cosmos-key',
  JWT_SECRET: 'jwt-secret',
  TWILIO_ACCOUNT_SID: 'AC00000000000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'twilio-token',
  TWILIO_PHONE_NUMBER: '+10000000000',
};

describe('environment configuration', () => {
  it('applies safe defaults for optional values', () => {
    const env = parse_env(valid_env);

    expect(env).toMatchObject({
      NODE_ENV: 'test',
      PORT: 3000,
      TRUST_PROXY: 1,
      COSMOS_DATABASE: 'bookmarkly-db',
      CORS_ALLOWED_ORIGINS: [],
      AUTH_RATE_LIMIT_WINDOW_MS: 900000,
      AUTH_RATE_LIMIT_MAX: 20,
      OTP_SEND_COOLDOWN_MS: 60000,
      OTP_DAILY_LIMIT: 5,
      OTP_DAILY_WINDOW_MS: 86400000,
      VERIFY_CODE_PHONE_WINDOW_MS: 900000,
      VERIFY_CODE_PHONE_MAX: 10,
      VERIFY_CODE_IP_MAX: 30,
      METADATA_RATE_LIMIT_WINDOW_MS: 60000,
      METADATA_RATE_LIMIT_MAX: 30,
    });
    expect(env.OTP_HASH_SECRET).toBeUndefined();
    expect(env.LOG_HASH_SECRET).toBeUndefined();
    expect(env.APPLICATIONINSIGHTS_CONNECTION_STRING).toBeUndefined();
  });

  it('parses explicit values', () => {
    const env = parse_env({
      ...valid_env,
      PORT: '8080',
      TRUST_PROXY: 'false',
      COSMOS_DATABASE: 'custom-db',
      OTP_HASH_SECRET: 'otp-secret',
      LOG_HASH_SECRET: 'log-secret',
      APPLICATIONINSIGHTS_CONNECTION_STRING: 'InstrumentationKey=test',
      CORS_ALLOWED_ORIGINS: ' https://a.example , ,https://b.example ',
      AUTH_RATE_LIMIT_MAX: '40',
    });

    expect(env).toMatchObject({
      PORT: 8080,
      TRUST_PROXY: false,
      COSMOS_DATABASE: 'custom-db',
      OTP_HASH_SECRET: 'otp-secret',
      LOG_HASH_SECRET: 'log-secret',
      APPLICATIONINSIGHTS_CONNECTION_STRING: 'InstrumentationKey=test',
      CORS_ALLOWED_ORIGINS: ['https://a.example', 'https://b.example'],
      AUTH_RATE_LIMIT_MAX: 40,
    });
  });

  it('treats empty optional strings as unset', () => {
    const env = parse_env({
      ...valid_env,
      COSMOS_DATABASE: '',
      OTP_HASH_SECRET: '',
      LOG_HASH_SECRET: '',
      APPLICATIONINSIGHTS_CONNECTION_STRING: '',
      TRUST_PROXY: '',
      PORT: '',
    });

    expect(env.COSMOS_DATABASE).toBe('bookmarkly-db');
    expect(env.OTP_HASH_SECRET).toBeUndefined();
    expect(env.LOG_HASH_SECRET).toBeUndefined();
    expect(env.APPLICATIONINSIGHTS_CONNECTION_STRING).toBeUndefined();
    expect(env.TRUST_PROXY).toBe(1);
    expect(env.PORT).toBe(3000);
  });

  it.each([
    ['JWT_SECRET', 'JWT_SECRET is not defined'],
    ['COSMOS_ENDPOINT', 'COSMOS_ENDPOINT and COSMOS_KEY must be defined'],
    ['COSMOS_KEY', 'COSMOS_ENDPOINT and COSMOS_KEY must be defined'],
    ['TWILIO_ACCOUNT_SID', 'TWILIO_ACCOUNT_SID is not defined'],
    ['TWILIO_AUTH_TOKEN', 'TWILIO_AUTH_TOKEN is not defined'],
    ['TWILIO_PHONE_NUMBER', 'TWILIO_PHONE_NUMBER is not defined'],
  ])('rejects a missing or empty %s', (key, message) => {
    expect(() => parse_env({ ...valid_env, [key]: '' })).toThrow(message);
  });

  it('rejects invalid numeric and enum values', () => {
    expect(() => parse_env({ ...valid_env, PORT: 'abc' })).toThrow(
      'Invalid environment configuration'
    );
    expect(() => parse_env({ ...valid_env, AUTH_RATE_LIMIT_MAX: '0' })).toThrow(
      'Invalid environment configuration'
    );
    expect(() => parse_env({ ...valid_env, NODE_ENV: 'PROD' })).toThrow(
      'Invalid environment configuration'
    );
  });
});
