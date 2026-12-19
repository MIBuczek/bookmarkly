import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const required_string = (message: string) =>
  z
    .string()
    .optional()
    .refine((value) => typeof value === 'string' && value.trim() !== '', { message })
    .transform((value) => value as string);

const optional_string = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== '' ? value : undefined));

const integer = (fallback: number, min = 1) =>
  z.preprocess(
    (value) => (value === undefined || value === '' ? undefined : value),
    z.coerce.number().int().min(min).default(fallback)
  );

const trust_proxy = z.preprocess(
  (value) => (value === undefined || value === '' ? undefined : value),
  z
    .union([z.literal('false'), z.coerce.number().int().min(0)])
    .default(1)
    .transform((value) => (value === 'false' ? false : value))
);

const origins = z
  .string()
  .optional()
  .transform((value) =>
    value
      ? value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean)
      : []
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: integer(3000),
  TRUST_PROXY: trust_proxy,

  COSMOS_ENDPOINT: required_string(
    'COSMOS_ENDPOINT and COSMOS_KEY must be defined in environment variables'
  ),
  COSMOS_KEY: required_string(
    'COSMOS_ENDPOINT and COSMOS_KEY must be defined in environment variables'
  ),
  COSMOS_DATABASE: z.preprocess(
    (value) => (value === undefined || value === '' ? undefined : value),
    z.string().default('bookmarkly-db')
  ),

  JWT_SECRET: required_string('JWT_SECRET is not defined'),
  OTP_HASH_SECRET: optional_string,
  LOG_HASH_SECRET: optional_string,

  TWILIO_ACCOUNT_SID: required_string('TWILIO_ACCOUNT_SID is not defined'),
  TWILIO_AUTH_TOKEN: required_string('TWILIO_AUTH_TOKEN is not defined'),
  TWILIO_PHONE_NUMBER: required_string('TWILIO_PHONE_NUMBER is not defined'),

  APPLICATIONINSIGHTS_CONNECTION_STRING: optional_string,
  CORS_ALLOWED_ORIGINS: origins,

  AUTH_RATE_LIMIT_WINDOW_MS: integer(15 * 60 * 1000),
  AUTH_RATE_LIMIT_MAX: integer(20),
  OTP_SEND_COOLDOWN_MS: integer(60 * 1000),
  OTP_DAILY_LIMIT: integer(5),
  OTP_DAILY_WINDOW_MS: integer(24 * 60 * 60 * 1000),
  VERIFY_CODE_PHONE_WINDOW_MS: integer(15 * 60 * 1000),
  VERIFY_CODE_PHONE_MAX: integer(10),
  VERIFY_CODE_IP_MAX: integer(30),
  METADATA_RATE_LIMIT_WINDOW_MS: integer(60 * 1000),
  METADATA_RATE_LIMIT_MAX: integer(30),
});

export type TEnv = z.infer<typeof envSchema>;

export const parse_env = (source: NodeJS.ProcessEnv = process.env): TEnv => {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return result.data;
};

export const env = parse_env();
