import type { RequestHandler } from 'express';
import { env } from 'config/env';

const ALLOW_METHODS = 'GET,POST,PATCH,DELETE,OPTIONS';
const ALLOW_HEADERS = 'Authorization, Content-Type';
const MAX_AGE_SECONDS = '600';

/**
 * Adds CORS headers only for explicitly allowed browser origins.
 *
 * Native clients do not need CORS, so the default allowlist is empty and no
 * Access-Control-* headers are sent until a web client is configured.
 */
export const create_cors = (allowed_origins: string[]): RequestHandler => {
  const allowed = new Set(allowed_origins);

  return (req, res, next) => {
    if (allowed.size === 0) {
      next();
      return;
    }

    res.vary('Origin');
    const origin = req.headers.origin;

    if (!origin || !allowed.has(origin)) {
      next();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', origin);

    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', ALLOW_METHODS);
      res.setHeader('Access-Control-Allow-Headers', ALLOW_HEADERS);
      res.setHeader('Access-Control-Max-Age', MAX_AGE_SECONDS);
      res.status(204).end();
      return;
    }

    next();
  };
};

export const cors = create_cors(env.CORS_ALLOWED_ORIGINS);
