import { register_shutdown_handlers, shutdown, type TShutdownOptions } from '../shutdown';

type TServer = TShutdownOptions['server'];

const make_server = ({ drain = true }: { drain?: boolean } = {}) => {
  const close_idle_connections = jest.fn();
  const close = jest.fn((callback?: (err?: Error) => void) => {
    if (drain) callback?.();
  });

  const server = { close, closeIdleConnections: close_idle_connections } as unknown as TServer;

  return { server, close, close_idle_connections };
};

describe('graceful shutdown', () => {
  it('drains the server, closes the database and exits cleanly', async () => {
    const { server, close, close_idle_connections } = make_server();
    const close_database = jest.fn().mockResolvedValue(undefined);
    const exit = jest.fn();

    await shutdown({ server, close: close_database, exit });

    expect(close).toHaveBeenCalledTimes(1);
    expect(close_idle_connections).toHaveBeenCalledTimes(1);
    expect(close_database).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('exits non-zero when closing the database fails', async () => {
    const { server } = make_server();
    const exit = jest.fn();

    await shutdown({
      server,
      close: jest.fn().mockRejectedValue(new Error('cosmos unavailable')),
      exit,
    });

    expect(exit).toHaveBeenCalledWith(1);
  });

  it('exits non-zero when the server does not drain before the deadline', async () => {
    const { server } = make_server({ drain: false });
    const exit = jest.fn();
    const finished = new Promise<void>((resolve) => {
      exit.mockImplementation(() => resolve());
    });

    void shutdown({ server, close: jest.fn(), exit, timeoutMs: 5 });

    await finished;

    expect(exit).toHaveBeenCalledWith(1);
  });

  it('registers one handler per termination signal and removes it after firing', async () => {
    const before = {
      SIGTERM: process.listenerCount('SIGTERM'),
      SIGINT: process.listenerCount('SIGINT'),
    };
    const { server } = make_server();
    const close = jest.fn().mockResolvedValue(undefined);
    const exit = jest.fn();

    register_shutdown_handlers({ server, close, exit });

    expect(process.listenerCount('SIGTERM')).toBe(before.SIGTERM + 1);
    expect(process.listenerCount('SIGINT')).toBe(before.SIGINT + 1);

    const listener = process.rawListeners('SIGTERM').at(-1);
    expect(listener).toBeDefined();
    listener?.();
    await new Promise((resolve) => setImmediate(resolve));

    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
    expect(process.listenerCount('SIGTERM')).toBe(before.SIGTERM);
    expect(process.listenerCount('SIGINT')).toBe(before.SIGINT + 1);
  });
});
