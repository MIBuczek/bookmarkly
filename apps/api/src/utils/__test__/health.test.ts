import type { Container } from '@azure/cosmos';
import { check_readiness } from 'utils/health';

type TReadableContainer = Pick<Container, 'read'>;

const container_with = (read: jest.Mock): TReadableContainer =>
  ({ read }) as unknown as TReadableContainer;

describe('readiness check', () => {
  it('resolves when the container read succeeds', async () => {
    const read = jest.fn().mockResolvedValue({ resource: { id: 'users' } });

    await expect(check_readiness(container_with(read))).resolves.toBeUndefined();
    expect(read).toHaveBeenCalledWith({ abortSignal: expect.any(AbortSignal) });
  });

  it('rejects when the container read fails', async () => {
    const read = jest.fn().mockRejectedValue(new Error('Cosmos unavailable'));

    await expect(check_readiness(container_with(read))).rejects.toThrow('Cosmos unavailable');
  });

  it('rejects and aborts the read when the deadline expires', async () => {
    let signal: AbortSignal | undefined;
    const read = jest.fn(({ abortSignal }: { abortSignal?: AbortSignal }) => {
      signal = abortSignal;
      return new Promise(() => {});
    });

    await expect(check_readiness(container_with(read), 5)).rejects.toThrow(
      'Readiness check timed out after 5ms'
    );
    expect(signal?.aborted).toBe(true);
  });
});
