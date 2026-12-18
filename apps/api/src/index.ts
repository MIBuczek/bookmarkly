import swaggerOptions from 'config/swagger';
import dotenv from 'dotenv';
import debug from 'debug';
import { closeDatabase, createDatabaseAndContainer } from 'config/cosmo';
import { register_shutdown_handlers } from 'shutdown';
import { create_app } from 'app';
import { flush_telemetry, init_telemetry } from 'config/telemetry';
import { log_error, log_event } from 'utils/log';
import path from 'path';
import fs from 'fs';

dotenv.config();
const serverDebug = debug('server');

if (!process.env.JWT_SECRET) {
  console.error('FATAL ERROR: JWT_SECRET is not defined.');
  process.exit(1);
}

init_telemetry();

const port = process.env.PORT ?? 3000;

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

const app = create_app({ swaggerSpec: build_swagger_spec() });

async function startServer(): Promise<void> {
  try {
    await createDatabaseAndContainer();

    const server = app.listen(port, () => {
      serverDebug(`Bookmarkly Service is running at http://localhost:${port}`);
    });

    register_shutdown_handlers({
      server,
      close: async () => {
        await closeDatabase();
        flush_telemetry();
      },
      exit: (code) => process.exit(code),
    });

    log_event('info', 'server_started', { port });
  } catch (error) {
    serverDebug('Failed to start server due to database error', error);
    log_error('server_start_failed', error);
    process.exit(1);
  }
}

void startServer();

export default app;
