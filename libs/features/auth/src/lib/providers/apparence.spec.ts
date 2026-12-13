import { Appearance } from 'react-native';
import { getSystemAppearance } from './apparence';

jest.mock('react-native', () => ({
  Appearance: {
    getColorScheme: jest.fn(),
  },
}));

const mockedGetColorScheme = Appearance.getColorScheme as jest.Mock;

describe('getSystemAppearance', () => {
  it('returns the system color scheme', () => {
    mockedGetColorScheme.mockReturnValue('dark');

    expect(getSystemAppearance()).toBe('dark');
  });

  it('falls back to light when the system has no preference', () => {
    mockedGetColorScheme.mockReturnValue(null);

    expect(getSystemAppearance()).toBe('light');
  });
});
