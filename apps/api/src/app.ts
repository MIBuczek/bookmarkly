import express, { Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import app_router from 'routes';
import { env } from 'config/env';
import { cors } from 'middleware/cors';
import { request_logger } from 'middleware/request-logger';
import { global_error_handler, not_found_handler } from 'middleware/error-handler';
import { request_id } from 'middleware/request-id';

const BODY_LIMIT = '100kb';

const security_headers = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      fontSrc: ["'self'", 'data:'],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      imgSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      connectSrc: ["'self'"],
      upgradeInsecureRequests: null,
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  frameguard: { action: 'deny' },
  hsts: { maxAge: 15552000, includeSubDomains: true },
  referrerPolicy: { policy: 'no-referrer' },
});

export type AppOptions = {
  swaggerSpec?: object;
  logging?: boolean;
};

/**
 * Builds the Express application: security headers, trust proxy, request IDs, body
 * parsing, the API router, optional Swagger UI, and the terminal 404 and error handlers.
 *
 * The server entry point calls this once, and tests call it to exercise the real
 * middleware stack without opening a port.
 */
export const create_app = ({
  swaggerSpec,
  logging = env.NODE_ENV !== 'test',
}: AppOptions = {}): Express => {
  const app = express();

  app.disable('x-powered-by');
  app.use(security_headers);
  app.use(cors);
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(request_id);

  if (logging) {
    app.use(request_logger);
  }

  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(express.urlencoded({ extended: false, limit: BODY_LIMIT }));
  app.use('/api', app_router);

  if (swaggerSpec) {
    app.use('/api-docs', swaggerUi.serve);
    app.get('/api-docs', swaggerUi.setup(swaggerSpec));
  }

  app.use(not_found_handler);
  app.use(global_error_handler);

  return app;
};
