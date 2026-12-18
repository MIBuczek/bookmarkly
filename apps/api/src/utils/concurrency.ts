import type { Resource } from '@azure/cosmos';

/**
 * Cosmos DB answers a replace whose `IfMatch` ETag is stale with 412. The API
 * reports that as a 409 so clients can reload the document and retry.
 */
export const is_precondition_failed = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;

  const candidate = error as { code?: unknown; statusCode?: unknown };
  return candidate.code === 412 || candidate.statusCode === 412;
};

export const etag_of = (resource?: Partial<Resource>): string | undefined =>
  typeof resource?._etag === 'string' && resource._etag.length > 0 ? resource._etag : undefined;
