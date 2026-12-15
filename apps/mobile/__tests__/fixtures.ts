import type { TLink, TUser, TUserSettings } from '@bookmarkly/shared/types';

export const testSettings: TUserSettings = {
  avatar: '',
  fontSize: 16,
  notification: 'granted' as TUserSettings['notification'],
  appearance: 'light',
  language: 'en',
};

export const testUser: TUser = {
  id: 'user-1',
  phone: '+10000000000',
  tokenVersion: 1,
  email: 'user@example.com',
  name: 'User',
  settings: testSettings,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

export const testLink: TLink = {
  id: 'link-1',
  userPhone: '+10000000000',
  url: 'https://example.com',
  title: 'Example',
  description: 'An example link',
  image: '',
  logo: '',
  author: '',
  source: '',
  tags: ['example'],
  read: false,
  comments: '',
  createdAt: '2024-01-01T00:00:00.000Z',
};

export const makeSettings = (overrides: Partial<TUserSettings> = {}): TUserSettings => ({
  ...testSettings,
  ...overrides,
});

export const makeUser = (overrides: Partial<TUser> = {}): TUser => ({
  ...testUser,
  ...overrides,
  settings: makeSettings(overrides.settings),
});

export const makeLink = (overrides: Partial<TLink> = {}): TLink => ({
  ...testLink,
  ...overrides,
});
