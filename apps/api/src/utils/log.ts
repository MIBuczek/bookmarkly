import { createHmac } from 'crypto';

export type TLogLevel = 'debug' | 'info' | 'warn' | 'error';
export type TLogFields = Record<string, unknown>;

const REDACTED = '[redacted]';
const SENSITIVE_KEY = /(authorization|cookie|otp|passcode|password|secret|token|api[-_]?key)/i;
const PHONE_KEY = /^(phone|userPhone|to|from)$/i;

const HASH_SECRET = process.env.LOG_HASH_SECRET ?? process.env.JWT_SECRET ?? 'bookmarkly-log';

/**
 * Stable pseudonym for a phone number. Phone numbers are the user identity in this
 * API, so logs carry a keyed hash instead: enough to correlate a user's requests,
 * not enough to read the number back out of Log Analytics.
 */
export const hash_user_id = (phone: string | undefined): string | undefined => {
  if (!phone) return undefined;

  return createHmac('sha256', HASH_SECRET).update(phone).digest('hex').slice(0, 16);
};

const redact_field = (key: string, value: unknown): unknown => {
  if (SENSITIVE_KEY.test(key)) return REDACTED;
  if (PHONE_KEY.test(key) && typeof value === 'string') return hash_user_id(value);

  return value;
};

/**
 * Drops credentials and OTPs before a field reaches stdout. Keys are matched, so a
 * caller cannot leak an `Authorization` header or an `otp` value by logging it.
 */
export const redact = (fields: TLogFields): TLogFields =>
  Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, redact_field(key, value)]));

const serialize_error = (error: unknown): TLogFields => {
  if (error instanceof Error) {
    return { name: error.name, message: error.message, stack: error.stack };
  }

  return { value: String(error) };
};

/**
 * Writes one JSON object per line, which Log Analytics and `jq` both read directly.
 * Errors go to stderr so a collector can route them separately.
 */
export const log_event = (level: TLogLevel, event: string, fields: TLogFields = {}): void => {
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    event,
    ...redact(fields),
  });
  const stream = level === 'error' ? process.stderr : process.stdout;

  stream.write(`${line}\n`);
};

export const log_error = (event: string, error: unknown, fields: TLogFields = {}): void => {
  log_event('error', event, { ...fields, error: serialize_error(error) });
};
