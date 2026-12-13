import { linkFormSchema, newLinkFormSchema } from './schemas';

describe('linkFormSchema', () => {
  it('accepts a valid link form', async () => {
    await expect(
      linkFormSchema.validate({
        title: 'React Native',
        description: 'A useful resource',
        tag: '',
      }),
    ).resolves.toMatchObject({ title: 'React Native' });
  });

  it('rejects a short title', async () => {
    await expect(linkFormSchema.validate({ title: 'a', description: 'A useful resource', tag: '' })).rejects.toThrow(
      'title_min_length',
    );
  });

  it('rejects a missing description', async () => {
    await expect(linkFormSchema.validate({ title: 'React Native', tag: '' })).rejects.toThrow('description_required');
  });

  it('rejects an overlong tag', async () => {
    await expect(
      linkFormSchema.validate({
        title: 'React Native',
        description: 'A useful resource',
        tag: 'a'.repeat(21),
      }),
    ).rejects.toThrow('Tag cannot exceed 20 characters');
  });
});

describe('newLinkFormSchema', () => {
  it('accepts a valid URL', async () => {
    await expect(newLinkFormSchema.validate({ url: 'https://example.com' })).resolves.toEqual({
      url: 'https://example.com',
    });
  });

  it('requires a URL', async () => {
    await expect(newLinkFormSchema.validate({ url: '' })).rejects.toThrow('url_required');
  });

  it('rejects a malformed URL', async () => {
    await expect(newLinkFormSchema.validate({ url: 'not-a-url' })).rejects.toThrow('url_pattern');
  });
});
