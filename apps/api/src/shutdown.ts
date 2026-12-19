import type { Server } from 'http';
import debug from 'debug';

const log = debug('app:shutdown');

export const SHUTDOWN_TIMEOUT_MS = 10_000;

export type TShutdownOptions = {
  server: Pick<Server, 'close'> & Partial<Pick<Server, 'closeIdleConnections'>>;
  close: () => Promise<void>;
  exit: (code: number) => void;
  timeoutMs?: number;
};

const close_server = (server: TShutdownOptions['server']): Promise<void> =>
  new Promise((resolve) => {
    server.close(() => resolve());
    server.closeIdleConnections?.();
  });

/**
 * Stops accepting requests, drains in-flight work, closes Cosmos, then exits.
 *
 * A hard deadline keeps a stuck connection from blocking a deploy: if the server
 * has not drained in time the process exits non-zero so the platform restarts it.
 */
export const shutdown = async ({
  server,
  close,
  exit,
  timeoutMs = SHUTDOWN_TIMEOUT_MS,
}: TShutdownOptions): Promise<void> => {
  const deadline = setTimeout(() => {
    log('Shutdown timed out after %dms', timeoutMs);
    exit(1);
  }, timeoutMs);
  deadline.unref?.();

  try {
    await close_server(server);
    await close();
    exit(0);
  } catch (error) {
    log('Shutdown failed:', error);
    exit(1);
  } finally {
    clearTimeout(deadline);
  }
};

export const register_shutdown_handlers = (options: TShutdownOptions): void => {
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      log('Received %s, shutting down', signal);
      void shutdown(options);
    });
  }
};
