import { lookup } from 'dns/promises';
import type { LookupAddress } from 'dns';
import ipaddr from 'ipaddr.js';

export const METADATA_URL_MAX_LENGTH = 2048;
export const METADATA_FETCH_OPTIONS = {
  timeout: 5000,
  maxRedirects: 3,
  size: 512 * 1024,
  compress: true,
  fields: ['url', 'title', 'description', 'author', 'image', 'keywords'],
  requestFilteringAgentOptions: {
    allowPrivateIPAddress: false,
    allowMetaIPAddress: false,
  },
};

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.azure.com',
]);

const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];
const IPV6_GLOBAL_UNICAST = ipaddr.parseCIDR('2000::/3');

export class MetadataRequestError extends Error {
  constructor(
    message: string,
    public readonly status: 400 | 502 | 504
  ) {
    super(message);
    this.name = 'MetadataRequestError';
  }
}

const normalizeHostname = (hostname: string): string =>
  hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
    .split('%')[0];

const isBlockedHostname = (hostname: string): boolean =>
  BLOCKED_HOSTNAMES.has(hostname) ||
  BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix));

export const isPublicIpAddress = (address: string): boolean => {
  const candidate = address.split('%')[0];

  if (!ipaddr.isValid(candidate)) {
    return false;
  }

  const parsed = ipaddr.parse(candidate);

  if (parsed.kind() === 'ipv4') {
    return parsed.range() === 'unicast';
  }

  if (parsed.range() !== 'unicast') {
    return false;
  }

  const [network, prefixLength] = IPV6_GLOBAL_UNICAST;
  return parsed.match(network, prefixLength);
};

const assertPublicIpAddress = (address: string): void => {
  if (!isPublicIpAddress(address)) {
    throw new MetadataRequestError('URL resolves to a blocked address', 400);
  }
};

export const parseMetadataUrl = (input: unknown): URL => {
  if (typeof input !== 'string' || input.trim().length === 0) {
    throw new MetadataRequestError('URL is required', 400);
  }

  if (input.length > METADATA_URL_MAX_LENGTH) {
    throw new MetadataRequestError('URL is too long', 400);
  }

  let url: URL;

  try {
    url = new URL(input.trim());
  } catch {
    throw new MetadataRequestError('Invalid URL', 400);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new MetadataRequestError('Only HTTP and HTTPS URLs are supported', 400);
  }

  if (url.username || url.password) {
    throw new MetadataRequestError('URL credentials are not allowed', 400);
  }

  if (url.port) {
    throw new MetadataRequestError('Only default HTTP and HTTPS ports are allowed', 400);
  }

  const hostname = normalizeHostname(url.hostname);

  if (!hostname) {
    throw new MetadataRequestError('URL host is required', 400);
  }

  if (isBlockedHostname(hostname)) {
    throw new MetadataRequestError('URL host is not allowed', 400);
  }

  if (ipaddr.isValid(hostname)) {
    assertPublicIpAddress(hostname);
  }

  return url;
};

export const resolveMetadataUrl = async (input: unknown): Promise<URL> => {
  const url = parseMetadataUrl(input);
  const hostname = normalizeHostname(url.hostname);

  if (ipaddr.isValid(hostname)) {
    return url;
  }

  let addresses: LookupAddress[];

  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new MetadataRequestError('URL host could not be resolved', 502);
  }

  if (addresses.length === 0) {
    throw new MetadataRequestError('URL host could not be resolved', 502);
  }

  addresses.forEach(({ address }) => assertPublicIpAddress(address));

  return url;
};
