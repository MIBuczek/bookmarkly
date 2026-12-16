import { lookup } from 'dns/promises';
import {
  isPublicIpAddress,
  MetadataRequestError,
  parseMetadataUrl,
  resolveMetadataUrl,
} from '../metadata-url';

jest.mock('dns/promises', () => ({
  lookup: jest.fn(),
}));

const lookupMock = lookup as jest.Mock;

describe('metadata URL safety', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('parseMetadataUrl', () => {
    it('accepts a public HTTP or HTTPS URL', () => {
      expect(parseMetadataUrl('https://example.com/article').toString()).toBe(
        'https://example.com/article'
      );
      expect(parseMetadataUrl('http://example.com').toString()).toBe('http://example.com/');
    });

    it('accepts default ports and normalizes them away', () => {
      expect(parseMetadataUrl('http://example.com:80').port).toBe('');
      expect(parseMetadataUrl('https://example.com:443').port).toBe('');
    });

    it.each([
      ['missing value', undefined],
      ['empty value', '   '],
      ['non-string value', 42],
      ['oversized value', `https://example.com/${'a'.repeat(2048)}`],
    ])('rejects %s', (_label, value) => {
      expect(() => parseMetadataUrl(value)).toThrow(MetadataRequestError);
    });

    it.each([
      ['file URL', 'file:///etc/passwd'],
      ['FTP URL', 'ftp://example.com/file'],
      ['javascript URL', 'javascript:alert(1)'],
      ['credentials', 'https://user:pass@example.com'],
      ['non-default port', 'https://example.com:8443'],
      ['localhost', 'http://localhost'],
      ['localhost suffix', 'http://app.localhost'],
      ['local hostname', 'http://printer.local'],
      ['internal hostname', 'http://metadata.google.internal'],
      ['home.arpa hostname', 'http://router.home.arpa'],
      ['private IPv4', 'http://10.0.0.1'],
      ['loopback IPv4', 'http://127.0.0.1'],
      ['link-local IPv4', 'http://169.254.169.254'],
      ['metadata IPv4', 'http://169.254.169.254/latest/meta-data'],
      ['unspecified IPv4', 'http://0.0.0.0'],
      ['private IPv6', 'http://[fc00::1]'],
      ['loopback IPv6', 'http://[::1]'],
      ['link-local IPv6', 'http://[fe80::1]'],
      ['IPv4-mapped IPv6', 'http://[::ffff:127.0.0.1]'],
    ])('rejects %s', (_label, value) => {
      expect(() => parseMetadataUrl(value)).toThrow(MetadataRequestError);
    });

    it('accepts a public IP literal', () => {
      expect(parseMetadataUrl('https://8.8.8.8').toString()).toBe('https://8.8.8.8/');
    });
  });

  describe('isPublicIpAddress', () => {
    it.each(['8.8.8.8', '1.1.1.1', '2001:4860:4860::8888'])(
      'allows public address %s',
      (address) => {
        expect(isPublicIpAddress(address)).toBe(true);
      }
    );

    it.each([
      '10.0.0.1',
      '172.16.0.1',
      '192.168.1.1',
      '127.0.0.1',
      '169.254.169.254',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      'fc00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '2001:db8::1',
      'not-an-ip',
    ])('blocks non-public address %s', (address) => {
      expect(isPublicIpAddress(address)).toBe(false);
    });
  });

  describe('resolveMetadataUrl', () => {
    it('resolves a hostname and validates every address', async () => {
      lookupMock.mockResolvedValue([
        { address: '93.184.216.34', family: 4 },
        { address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 },
      ]);

      await expect(resolveMetadataUrl('https://example.com/article')).resolves.toBeInstanceOf(URL);
      expect(lookupMock).toHaveBeenCalledWith('example.com', {
        all: true,
        verbatim: true,
      });
    });

    it('rejects a hostname when any resolved address is blocked', async () => {
      lookupMock.mockResolvedValue([
        { address: '93.184.216.34', family: 4 },
        { address: '10.0.0.1', family: 4 },
      ]);

      await expect(resolveMetadataUrl('https://example.com')).rejects.toMatchObject({
        name: 'MetadataRequestError',
        status: 400,
      });
    });

    it('returns 502 when DNS resolution fails', async () => {
      lookupMock.mockRejectedValue(new Error('ENOTFOUND'));

      await expect(resolveMetadataUrl('https://missing.example')).rejects.toMatchObject({
        name: 'MetadataRequestError',
        status: 502,
      });
    });

    it('returns 502 when DNS returns no addresses', async () => {
      lookupMock.mockResolvedValue([]);

      await expect(resolveMetadataUrl('https://missing.example')).rejects.toMatchObject({
        name: 'MetadataRequestError',
        status: 502,
      });
    });

    it('does not perform DNS lookup for an IP literal', async () => {
      await expect(resolveMetadataUrl('https://8.8.8.8')).resolves.toBeInstanceOf(URL);
      expect(lookupMock).not.toHaveBeenCalled();
    });
  });
});
