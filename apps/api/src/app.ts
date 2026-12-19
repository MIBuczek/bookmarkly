import express, { Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import cookieParser from 'cookie-parser';
import app_router from 'routes';
import { request_logger } from 'middleware/request-logger';
import { global_error_handler, not_found_handler } from 'middleware/error-handler';
import { request_id } from 'middleware/request-id';

export type AppOptions = {
  swaggerSpec?: object;
  logging?: boolean;
};

/**
 * Builds the Express application: trust proxy, request IDs, body parsing, the API
 * router, optional Swagger UI, and the terminal 404 and error handlers.
 *
 * The server entry point calls this once, and tests call it to exercise the real
 * middleware stack without opening a port.
 */
export const create_app = ({
  swaggerSpec,
  logging = process.env.NODE_ENV !== 'test',
}: AppOptions = {}): Express => {
  const app = express();
  const trustProxy = process.env.TRUST_PROXY;

  if (trustProxy === 'false') {
    app.set('trust proxy', false);
  } else {
    const hops = Number(trustProxy ?? 1);
    app.set('trust proxy', Number.isFinite(hops) ? hops : 1);
  }

  app.use(request_id);

  if (logging) {
    app.use(request_logger);
  }

  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use('/api', app_router);

  if (swaggerSpec) {
    app.use('/api-docs', swaggerUi.serve);
    app.get('/api-docs', swaggerUi.setup(swaggerSpec));
  }

  app.use(not_found_handler);
  app.use(global_error_handler);

  return app;
};
