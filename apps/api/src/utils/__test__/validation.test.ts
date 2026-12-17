import {
  createLinkRequestSchema,
  linkCreateSchema,
  linkIdParamSchema,
  linkUpdateSchema,
  metadataRequestSchema,
  signInRequestSchema,
  signUpRequestSchema,
  updateLinkRequestSchema,
  userSettingsRequestSchema,
  verifyCodeRequestSchema,
} from '../validation';

const phone = '+1234567890';
const settings = {
  avatar: 'Ryker',
  fontSize: 16,
  notification: 'granted' as const,
  appearance: 'light' as const,
  language: 'en',
};
const user = {
  phone,
  email: 'user@example.com',
  name: 'Test User',
  settings,
};
const link = {
  url: 'https://example.com',
  title: 'Example',
  description: 'Description',
  image: 'https://example.com/image.png',
  author: 'Author',
  tags: ['example'],
};

describe('request validation schemas', () => {
  it('strips unknown sign-up fields and keeps the accepted user fields', () => {
    const result = signUpRequestSchema.parse({
      user: { ...user, country: { code: 'PL' }, terms: true },
    });

    expect(result.user).toEqual(user);
  });

  it('rejects server-owned sign-up fields', () => {
    const result = signUpRequestSchema.safeParse({ user: { ...user, id: 'client-id' } });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].path).toEqual(['user', 'id']);
    }
  });

  it('rejects invalid phone and OTP formats', () => {
    expect(signInRequestSchema.safeParse({ phone: '123' }).success).toBe(false);
    expect(verifyCodeRequestSchema.safeParse({ phone, otp: '12345' }).success).toBe(false);
  });

  it('strips unknown settings and rejects server-owned settings fields', () => {
    const accepted = userSettingsRequestSchema.parse({
      settings: { appearance: 'dark', extra: true },
    });
    expect(accepted.settings).toEqual({ appearance: 'dark' });

    const rejected = userSettingsRequestSchema.safeParse({
      settings: { appearance: 'dark' },
      tokenVersion: 10,
    });
    expect(rejected.success).toBe(false);
  });

  it('rejects invalid settings values', () => {
    expect(userSettingsRequestSchema.safeParse({ settings: { appearance: 'blue' } }).success).toBe(
      false
    );
    expect(userSettingsRequestSchema.safeParse({ settings: { fontSize: 'large' } }).success).toBe(
      false
    );
  });

  it('strips unknown link fields and rejects server-owned link fields', () => {
    const accepted = linkCreateSchema.parse({ ...link, extra: true });
    expect(accepted).toEqual(link);

    const rejected = linkCreateSchema.safeParse({ ...link, userPhone: phone });
    expect(rejected.success).toBe(false);
    if (!rejected.success) {
      expect(rejected.error.issues[0].path).toEqual(['userPhone']);
    }
  });

  it('rejects invalid link URLs and oversized titles', () => {
    expect(linkCreateSchema.safeParse({ ...link, url: 'not-a-url' }).success).toBe(false);
    expect(linkCreateSchema.safeParse({ ...link, title: 'x'.repeat(201) }).success).toBe(false);
    expect(linkUpdateSchema.safeParse({ url: 'not-a-url' }).success).toBe(false);
    expect(linkUpdateSchema.safeParse({ title: 'x'.repeat(201) }).success).toBe(false);
  });

  it('accepts partial link updates and rejects id updates', () => {
    expect(linkUpdateSchema.parse({ read: true })).toEqual({ read: true });
    expect(linkUpdateSchema.safeParse({ id: 'link-1' }).success).toBe(false);
    expect(updateLinkRequestSchema.safeParse({ link: { id: 'link-1' } }).success).toBe(false);
    expect(createLinkRequestSchema.safeParse({ link }).success).toBe(true);
  });

  it('requires a metadata URL and a non-empty link id', () => {
    expect(metadataRequestSchema.safeParse({}).success).toBe(false);
    expect(metadataRequestSchema.parse({ url: 'https://example.com' })).toEqual({
      url: 'https://example.com',
    });
    expect(linkIdParamSchema.safeParse({ id: '' }).success).toBe(false);
    expect(linkIdParamSchema.parse({ id: 'link-1' })).toEqual({ id: 'link-1' });
  });
});
