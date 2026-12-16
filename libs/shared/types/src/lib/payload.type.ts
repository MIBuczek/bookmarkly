import type { TCreateLink, TUpdateLink } from './links.type';
import type { TUserSettings } from './user.type';

export type TAddLinkPayload = {
  link: TCreateLink;
};

export type TUpdateLinkPayload = {
  link: TUpdateLink;
};

export type TDeleteLinkPayload = {
  id: string;
};

export type TUpdateUserSettingsPayload = {
  settings: Partial<TUserSettings>;
};
