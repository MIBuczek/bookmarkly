import { renderHook } from '@testing-library/react-native';
import { Colors } from '@bookmarkly/shared/utils';
import { useColorScheme } from './useColorScheme';
import { useThemeColor } from './useThemeColor';

jest.mock('./useColorScheme', () => ({
  useColorScheme: jest.fn(),
}));

const mockedUseColorScheme = useColorScheme as jest.Mock;

describe('useThemeColor', () => {
  it('selects the color for the active scheme', async () => {
    mockedUseColorScheme.mockReturnValue('dark');

    const { result } = await renderHook(() => useThemeColor('icon'));

    expect(result.current).toBe(Colors.dark.icon);
  });

  it('selects the light color when the scheme is light', async () => {
    mockedUseColorScheme.mockReturnValue('light');

    const { result } = await renderHook(() => useThemeColor('background'));

    expect(result.current).toBe(Colors.light.background);
  });
});
