import { getFontFamily, getFontSize, getTextStyle } from './text-styles';

describe('getTextStyle', () => {
  it('returns the title style', () => {
    expect(getTextStyle('title')).toContain('text-2xl');
    expect(getTextStyle('title')).toContain('font-bold');
  });

  it('returns the subtitle style', () => {
    expect(getTextStyle('subtitle')).toContain('text-xl');
    expect(getTextStyle('subtitle')).toContain('font-semibold');
  });

  it('returns the link style', () => {
    expect(getTextStyle('link')).toContain('text-blue-600');
  });

  it('falls back to the default style', () => {
    expect(getTextStyle()).toContain('text-dark-700');
  });
});

describe('getFontFamily', () => {
  it('maps text types to Inter families', () => {
    expect(getFontFamily('title')).toBe('InterBold');
    expect(getFontFamily('subtitle')).toBe('InterSemiBold');
    expect(getFontFamily()).toBe('InterRegular');
  });
});

describe('getFontSize', () => {
  it('scales named sizes from the base font size', () => {
    expect(getFontSize('xs', 16)).toBeCloseTo(11.44);
    expect(getFontSize('sm', 16)).toBe(14);
    expect(getFontSize('md', 16)).toBe(16);
    expect(getFontSize('lg', 16)).toBe(18);
    expect(getFontSize('xl', 16)).toBe(20);
    expect(getFontSize('2xl', 16)).toBe(24);
    expect(getFontSize('3xl', 16)).toBe(28);
    expect(getFontSize('md')).toBe(14);
  });

  it('returns explicit numeric sizes unchanged', () => {
    expect(getFontSize(21, 16)).toBe(21);
  });
});
