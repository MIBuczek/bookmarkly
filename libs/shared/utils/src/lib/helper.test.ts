import { formatDate, safeJsonParse } from './helper';

describe('formatDate', () => {
  it('formats a date as DD/MM/YYYY', () => {
    expect(formatDate('2024-03-05T12:00:00')).toBe('05/03/2024');
  });

  it('returns N/A when the value is missing', () => {
    expect(formatDate(undefined)).toBe('N/A');
    expect(formatDate('')).toBe('N/A');
  });
});

describe('safeJsonParse', () => {
  it('parses valid JSON', () => {
    expect(safeJsonParse<{ id: number }>('{"id":1}')).toEqual({ id: 1 });
  });

  it('throws a prefixed error for invalid JSON', () => {
    expect(() => safeJsonParse('{')).toThrow('[safeJsonParse]');
  });
});
