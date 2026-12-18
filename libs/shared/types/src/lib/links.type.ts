export type TLink = {
  id: string;
  userPhone: string;
  url: string;
  title: string;
  description: string;
  image: string;
  logo: string;
  author: string;
  source: string;
  tags: string[];
  read: boolean;
  comments: string;
  createdAt: string;
};

export type TCreateLink = Pick<TLink, 'url' | 'title' | 'description' | 'author' | 'image' | 'tags'> &
  Partial<Pick<TLink, 'logo' | 'source' | 'read' | 'comments'>>;

export type TUpdateLink = Partial<Omit<TLink, 'id' | 'userPhone' | 'createdAt' | 'updatedAt'>>;

export type TNewLink = TCreateLink & Pick<TLink, 'userPhone'>;

export type TMetadata = {
  url: string | null;
};

export type TGeneratedMetadataLink = {
  url: string;
  title: string;
  description: string;
  author: string;
  image: string;
  keywords: string[];
};

export type TLinkDraft = TGeneratedMetadataLink & Pick<TLink, 'tags'>;

export type TLinksResponse = {
  count: number;
  links: TLink[];
  continuationToken: string | null;
};

export type TLinkResponse = {
  message: string;
  data: TLink;
};

export type TDeleteLinkResponse = {
  message: string;
  id: string;
};

export type TGenerateMetadataResponse = {
  data: TGeneratedMetadataLink;
};

export type ILink = TLink;
export type INewLink = TNewLink;
