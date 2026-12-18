import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import type {
  TAddLinkPayload,
  TApiErrorResponse,
  TAddUser,
  TCreateLink,
  TDeleteLinkResponse,
  TGeneratedMetadataLink,
  TLink,
  TLinkDraft,
  TLinkResponse,
  TLinksResponse,
  TNotificationPermission,
  TOTP,
  TSignInPayload,
  TSignInResponse,
  TSignUpPayload,
  TSignUpResponse,
  TUpdateLink,
  TUpdateUserSettingsPayload,
  TUpdateUserSettingsResponse,
  TUser,
  TUserSettings,
  TVerifyCodePayload,
  TVerifyCodeResponse,
  TVerifySessionResponse,
} from '../index';

const settings: TUserSettings = {
  avatar: 'Ryker',
  fontSize: 16,
  notification: 'granted',
  appearance: 'light',
  language: 'en',
};

const user: TUser = {
  id: 'user-1',
  phone: '+10000000000',
  tokenVersion: 0,
  email: 'user@example.com',
  name: 'User',
  settings,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

const addUser: TAddUser = {
  phone: user.phone,
  email: user.email,
  name: user.name,
  settings,
};

const link: TLink = {
  id: 'link-1',
  userPhone: user.phone,
  url: 'https://example.com',
  title: 'Example',
  description: 'Example link',
  image: 'https://example.com/image.png',
  logo: 'https://example.com/logo.png',
  author: 'Author',
  source: 'Example',
  tags: ['example'],
  read: false,
  comments: '',
  createdAt: '2024-01-01T00:00:00.000Z',
};

const createLink: TCreateLink = {
  url: link.url,
  title: link.title,
  description: link.description,
  image: link.image,
  author: link.author,
  tags: link.tags,
};

const updateLink: TUpdateLink = { read: true };
const metadata: TGeneratedMetadataLink = {
  url: link.url,
  title: link.title,
  description: link.description,
  image: link.image,
  author: link.author,
  keywords: link.tags,
};
const draft: TLinkDraft = { ...metadata, tags: metadata.keywords };

const otp: TOTP = {
  id: 'otp-1',
  phone: user.phone,
  otpHash: 'a'.repeat(64),
  expiresAt: '2024-01-01T00:05:00.000Z',
  isUsed: false,
  attempts: 0,
};

const signInPayload: TSignInPayload = { phone: user.phone };
const signUpPayload: TSignUpPayload = { user: addUser };
const verifyCodePayload: TVerifyCodePayload = { phone: user.phone, otp: '123456' };
const addLinkPayload: TAddLinkPayload = { link: createLink };
const updateSettingsPayload: TUpdateUserSettingsPayload = { settings: { appearance: 'dark' } };

const apiErrorResponse: TApiErrorResponse = {
  error: 'NotFound',
  message: 'Route not found',
  requestId: 'req-1',
};

const signUpResponse: TSignUpResponse = { message: 'registered', userId: user.id };
const signInResponse: TSignInResponse = { message: 'sent', phone: user.phone };
const verifyCodeResponse: TVerifyCodeResponse = { message: 'authenticated', user, token: 'jwt' };
const verifySessionResponse: TVerifySessionResponse = { valid: true, user, token: 'jwt' };
const linksResponse: TLinksResponse = { count: 1, links: [link], continuationToken: null };
const linkResponse: TLinkResponse = { message: 'saved', data: link };
const deleteLinkResponse: TDeleteLinkResponse = { message: 'deleted', id: link.id };
const updateSettingsResponse: TUpdateUserSettingsResponse = {
  message: 'updated',
  settings,
};

describe('shared API contracts', () => {
  it('uses a runtime-agnostic notification wire value', () => {
    const statuses: TNotificationPermission[] = ['granted', 'denied', 'undetermined'];
    expect(statuses).toContain(settings.notification);
  });

  it('covers the stable API error response contract', () => {
    expect(apiErrorResponse.error).toBe('NotFound');
    expect(apiErrorResponse.requestId).toBe('req-1');
  });

  it('covers sign-up and sign-in payloads and responses', () => {
    expect(signUpPayload.user.settings.notification).toBe('granted');
    expect(signUpResponse.userId).toBe(user.id);
    expect(signInPayload.phone).toBe(user.phone);
    expect(signInResponse.phone).toBe(user.phone);
  });

  it('covers verify-code and session responses', () => {
    expect(verifyCodePayload.otp).toBe('123456');
    expect(verifyCodeResponse.user).toBe(user);
    expect(verifySessionResponse).toMatchObject({ valid: true, token: 'jwt' });
  });

  it('covers user-settings payloads and responses', () => {
    expect(updateSettingsPayload.settings.appearance).toBe('dark');
    expect(updateSettingsResponse.settings).toBe(settings);
  });

  it('covers link create, update, list, and delete contracts', () => {
    expect(addLinkPayload.link).toBe(createLink);
    expect(updateLink).toEqual({ read: true });
    expect(linksResponse.links[0]).toBe(link);
    expect(linkResponse.data).toBe(link);
    expect(deleteLinkResponse.id).toBe(link.id);
  });

  it('covers generate-metadata contracts', () => {
    expect(metadata.keywords).toEqual(['example']);
    expect(draft.tags).toEqual(metadata.keywords);
  });

  it('covers OTP documents', () => {
    expect(otp).toMatchObject({ phone: user.phone, isUsed: false, attempts: 0 });
  });

  it('has no Expo or React Native imports', () => {
    const source = readdirSync(__dirname)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
      .map((file) => readFileSync(join(__dirname, file), 'utf8'))
      .join('\n');

    expect(source).not.toMatch(/from\s+['"](expo-|react-native)/);
  });
});
