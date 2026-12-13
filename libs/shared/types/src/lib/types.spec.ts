import type { TCreateLink, TLink } from '../index';

describe('shared types', () => {
  it('exposes link types through the barrel', () => {
    const link: TLink = {
      id: '1',
      userPhone: '+10000000000',
      url: 'https://example.com',
      title: 'Example',
      description: 'Example',
      image: '',
      logo: '',
      author: '',
      source: '',
      tags: [],
      read: false,
      comments: '',
      createdAt: '2024-01-01T00:00:00.000Z',
    };
    const createLink: TCreateLink = link;

    expect(createLink.url).toBe('https://example.com');
  });
});
