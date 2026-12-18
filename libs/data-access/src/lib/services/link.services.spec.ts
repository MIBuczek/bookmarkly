import { axiosInstance, API_URLS } from './utils';
import linkServices from './link.services';
import { linksMock } from '../mocks/links';
import type { TCreateLink, TGeneratedMetadataLink } from '@bookmarkly/shared/types';

jest.mock('./utils', () => ({
  API_URLS: {
    GENERATE_METADATA_URL: '/generate-metadata',
    LINKS_URL: '/links',
  },
  axiosInstance: {
    post: jest.fn(),
    get: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedPost = axiosInstance.post as jest.Mock;
const mockedGet = axiosInstance.get as jest.Mock;
const mockedPatch = axiosInstance.patch as jest.Mock;
const mockedDelete = axiosInstance.delete as jest.Mock;

const createLink = Object.fromEntries(
  Object.entries(linksMock[0]).filter(([key]) => key !== 'id' && key !== 'createdAt'),
) as TCreateLink;

const metadata: TGeneratedMetadataLink = {
  ...linksMock[0],
  tags: undefined,
  keywords: ['coding', 'mobile'],
} as unknown as TGeneratedMetadataLink;

describe('linkServices', () => {
  beforeEach(() => jest.clearAllMocks());

  it('generates metadata for a URL', async () => {
    mockedPost.mockResolvedValue({ data: { data: metadata } });

    await expect(linkServices.generateMetadata('https://example.com')).resolves.toEqual({ data: metadata });
    expect(mockedPost).toHaveBeenCalledWith(API_URLS.GENERATE_METADATA_URL, { url: 'https://example.com' });
  });

  it('loads every link across pages', async () => {
    mockedGet
      .mockResolvedValueOnce({
        data: { links: linksMock.slice(0, 1), count: 1, continuationToken: 'page-2' },
      })
      .mockResolvedValueOnce({
        data: { links: linksMock.slice(1), count: linksMock.length - 1, continuationToken: null },
      });

    await expect(linkServices.getAllLink()).resolves.toEqual({
      links: linksMock,
      count: linksMock.length,
    });
    expect(mockedGet).toHaveBeenNthCalledWith(1, API_URLS.LINKS_URL, {
      params: { limit: 100 },
    });
    expect(mockedGet).toHaveBeenNthCalledWith(2, API_URLS.LINKS_URL, {
      params: { limit: 100, continuationToken: 'page-2' },
    });
  });

  it('stops after a single page when the API returns no token', async () => {
    mockedGet.mockResolvedValue({
      data: { links: linksMock, count: linksMock.length, continuationToken: null },
    });

    await expect(linkServices.getAllLink()).resolves.toEqual({
      links: linksMock,
      count: linksMock.length,
    });
    expect(mockedGet).toHaveBeenCalledTimes(1);
  });

  it('adds a link', async () => {
    mockedPost.mockResolvedValue({ data: { message: 'ok', data: linksMock[0] } });

    await expect(linkServices.addLink(createLink)).resolves.toEqual({ message: 'ok', data: linksMock[0] });
    expect(mockedPost).toHaveBeenCalledWith(API_URLS.LINKS_URL, { link: createLink });
  });

  it('does not mutate the link payload', async () => {
    mockedPost.mockResolvedValue({ data: { message: 'ok', data: linksMock[0] } });
    const original = { ...createLink };

    await linkServices.addLink(createLink);

    expect(createLink).toEqual(original);
  });

  it('updates a link', async () => {
    const update = { title: 'Updated title' };
    mockedPatch.mockResolvedValue({ data: { message: 'ok', data: { ...linksMock[0], ...update } } });

    await expect(linkServices.updateLink(linksMock[0].id, update)).resolves.toEqual({
      message: 'ok',
      data: { ...linksMock[0], ...update },
    });
    expect(mockedPatch).toHaveBeenCalledWith(`${API_URLS.LINKS_URL}/${linksMock[0].id}`, { link: update });
  });

  it('strips server-owned fields from update payloads', async () => {
    const fullLink = linksMock[0];
    mockedPatch.mockResolvedValue({ data: { message: 'ok', data: fullLink } });

    await linkServices.updateLink(fullLink.id, { ...fullLink, title: 'Updated title' });

    const payload = mockedPatch.mock.calls[0][1].link;
    expect(payload).toMatchObject({ title: 'Updated title', url: fullLink.url });
    expect(payload).not.toHaveProperty('id');
    expect(payload).not.toHaveProperty('userPhone');
    expect(payload).not.toHaveProperty('createdAt');
  });

  it('deletes a link', async () => {
    mockedDelete.mockResolvedValue({});

    await expect(linkServices.deleteLink(linksMock[0].id)).resolves.toBeUndefined();
    expect(mockedDelete).toHaveBeenCalledWith(`${API_URLS.LINKS_URL}/${linksMock[0].id}`);
  });

  it('wraps request errors with the method name', async () => {
    mockedGet.mockRejectedValue(new Error('network'));

    await expect(linkServices.getAllLink()).rejects.toThrow('[getAllLink]');
  });

  it('wraps metadata errors', async () => {
    mockedPost.mockRejectedValue(new Error('network'));

    await expect(linkServices.generateMetadata('https://example.com')).rejects.toThrow('[generateMetadata]');
  });

  it('wraps add-link errors', async () => {
    mockedPost.mockRejectedValue(new Error('network'));

    await expect(linkServices.addLink(createLink)).rejects.toThrow('[addLink]');
  });

  it('wraps update-link errors', async () => {
    mockedPatch.mockRejectedValue(new Error('network'));

    await expect(linkServices.updateLink(linksMock[0].id, { title: 'Updated' })).rejects.toThrow('[updateLink]');
  });

  it('wraps delete-link errors', async () => {
    mockedDelete.mockRejectedValue(new Error('network'));

    await expect(linkServices.deleteLink(linksMock[0].id)).rejects.toThrow('[deleteLink]');
  });
});
