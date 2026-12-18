import express from 'express';
import swaggerUi from 'swagger-ui-express';
import swaggerOptions from 'config/swagger';
import cookieParser from 'cookie-parser';
import logger from 'morgan';
import dotenv from 'dotenv';
import debug from 'debug';
import app_router from 'routes';
import { createDatabaseAndContainer } from 'config/cosmo';
import { global_error_handler, not_found_handler } from 'middleware/error-handler';
import { request_id } from 'middleware/request-id';
import path from 'path';
import fs from 'fs';

dotenv.config();
const serverDebug = debug('server');

if (!process.env.JWT_SECRET) {
  console.error('FATAL ERROR: JWT_SECRET is not defined.');
  process.exit(1);
}

const app = express();
const port = process.env.PORT ?? 3000;
const trustProxy = process.env.TRUST_PROXY;

if (trustProxy === 'false') {
  app.set('trust proxy', false);
} else {
  const hops = Number(trustProxy ?? 1);
  app.set('trust proxy', Number.isFinite(hops) ? hops : 1);
}

/* Swagger Documentation */
function build_swagger_spec(): object | undefined {
  const swagger_path = path.join(__dirname, 'swagger.json');

  if (process.env.NODE_ENV === 'production') {
    // Production images ship the spec generated at build time, so swagger-jsdoc stays a dev dependency.
    return fs.existsSync(swagger_path)
      ? JSON.parse(fs.readFileSync(swagger_path, 'utf8'))
      : undefined;
  }

  // Development: Generate on the fly so changes are reflected immediately
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- swagger-jsdoc is a dev dependency
  const swagger_jsdoc: typeof import('swagger-jsdoc') = require('swagger-jsdoc');
  return swagger_jsdoc(swaggerOptions);
}

const swaggerSpec = build_swagger_spec();

/* Middleware */
// Middleware to parse JSON request bodies and cookie headers.
// Also attaches the logger middleware to the application router, which logs all incoming requests to the console.
// The global error handler is attached to the application as the last middleware to catch all errors and send a formatted response.
// See https://expressjs.com/en/guide/using-middleware.html for more information about middleware in Express.js./
app.use(request_id);
app.use(logger('dev'));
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

async function startServer(): Promise<void> {
  try {
    await createDatabaseAndContainer();

    app.listen(port, () => {
      serverDebug(`Bookmarkly Service is running at http://localhost:${port}`);
    });
  } catch (error) {
    serverDebug('Failed to start server due to database error', error);
    process.exit(1);
  }
}

void startServer();

export default app;
