import type { Container } from '@azure/cosmos';

export const READINESS_TIMEOUT_MS = 2_000;

type TReadableContainer = Pick<Container, 'read'>;

/**
 * Verifies that Cosmos DB can serve a request.
 *
 * The container read is bounded so a stalled dependency cannot hold the readiness
 * probe open; the abort signal cancels the SDK request when the deadline expires.
 */
export const check_readiness = async (
  container: TReadableContainer,
  timeoutMs = READINESS_TIMEOUT_MS
): Promise<void> => {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;

  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Readiness check timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    await Promise.race([container.read({ abortSignal: controller.signal }), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};
