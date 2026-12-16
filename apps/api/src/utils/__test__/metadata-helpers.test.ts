import { model_metadata } from '../metadata-helpers';

describe('Metadata Helpers', () => {
  describe('model_metadata', () => {
    it('should correctly map basic metadata properties', () => {
      const input = {
        url: 'https://example.com',
        title: 'Example Title',
        description: 'An example description',
        author: 'John Doe',
        image: 'https://example.com/image.png',
        extra: 'this should be ignored',
      };

      const result = model_metadata(input);

      expect(result.url).toBe(input.url);
      expect(result.title).toBe(input.title);
      expect(result.description).toBe(input.description);
      expect(result.author).toBe(input.author);
      expect(result.image).toBe(input.image);
      // Verify extra properties are not present on the class instance
      expect((result as any).extra).toBeUndefined();
    });

    it('should parse keywords string into a trimmed array', () => {
      const input = {
        keywords: 'react, typescript,  jest , web-development ',
      };

      const result = model_metadata(input);

      expect(result.keywords).toEqual(['react', 'typescript', 'jest', 'web-development']);
    });

    it('should handle missing keywords gracefully', () => {
      const result = model_metadata({});
      expect(result.keywords).toEqual([]);
    });

    it('should handle an empty keywords string', () => {
      const result = model_metadata({ keywords: '' });
      expect(result.keywords).toEqual([]);
    });

    it('should provide default empty strings for missing fields', () => {
      const result = model_metadata({});

      expect(result.url).toBe('');
      expect(result.title).toBe('');
      expect(result.description).toBe('');
      expect(result.author).toBe('');
      expect(result.image).toBe('');
    });

    it('should ignore properties that are not part of the LinkMetaData class', () => {
      const input = {
        title: 'Valid Title',
        malicious: 'hack',
      };

      const result = model_metadata(input);

      expect(result.title).toBe('Valid Title');
      expect(result.hasOwnProperty('malicious')).toBe(false);
    });
  });
});
