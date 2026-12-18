import { API_URLS, axiosInstance } from './utils';
import { TCreateLink, TGeneratedMetadataLink, TLink, TLinksResponse, TUpdateLink } from '@bookmarkly/shared/types';

const LINKS_PAGE_SIZE = 100;

const UPDATE_FIELDS = [
  'url',
  'title',
  'description',
  'image',
  'logo',
  'author',
  'source',
  'tags',
  'read',
  'comments',
] as const satisfies readonly (keyof TUpdateLink)[];

const toUpdatePayload = (linkData: TUpdateLink): TUpdateLink => {
  const payload: TUpdateLink = {};
  for (const field of UPDATE_FIELDS) {
    if (linkData[field] !== undefined) {
      (payload as Record<string, unknown>)[field] = linkData[field];
    }
  }
  return payload;
};

const generateMetadata = async (url: string): Promise<{ data: TGeneratedMetadataLink }> => {
  try {
    const response = await axiosInstance.post(API_URLS.GENERATE_METADATA_URL, { url });
    return response.data;
  } catch (e) {
    throw new Error('[generateMetadata] ' + JSON.stringify(e));
  }
};

const getAllLink = async (): Promise<{ links: TLink[]; count: number }> => {
  try {
    const links: TLink[] = [];
    let continuationToken: string | null = null;

    do {
      const response = await axiosInstance.get(API_URLS.LINKS_URL, {
        params: {
          limit: LINKS_PAGE_SIZE,
          ...(continuationToken ? { continuationToken } : {}),
        },
      });
      const page = response.data as TLinksResponse;

      links.push(...page.links);
      continuationToken = page.continuationToken ?? null;
    } while (continuationToken);

    return { links, count: links.length };
  } catch (e) {
    throw new Error('[getAllLink] ' + JSON.stringify(e));
  }
};

const addLink = async (
  linkData: TCreateLink,
): Promise<{
  message: string;
  data: TLink;
}> => {
  try {
    const response = await axiosInstance.post(API_URLS.LINKS_URL, { link: linkData });
    return response.data;
  } catch (e) {
    throw new Error('[addLink] ' + JSON.stringify(e));
  }
};

const updateLink = async (
  id: string,
  linkData: TUpdateLink,
): Promise<{
  message: string;
  data: TLink;
}> => {
  try {
    const response = await axiosInstance.patch(`${API_URLS.LINKS_URL}/${id}`, {
      link: toUpdatePayload(linkData),
    });
    return response.data;
  } catch (e) {
    throw new Error('[updateLink] ' + JSON.stringify(e));
  }
};

const deleteLink = async (id: string): Promise<void> => {
  try {
    await axiosInstance.delete(`${API_URLS.LINKS_URL}/${id}`);
  } catch (e) {
    throw new Error('[deleteLink] ' + JSON.stringify(e));
  }
};

const linkServices = {
  addLink,
  updateLink,
  deleteLink,
  getAllLink,
  generateMetadata,
};

export default linkServices;
