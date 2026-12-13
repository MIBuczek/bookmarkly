/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@bookmarkly/shared/utils';
import { useColorScheme } from './useColorScheme';

export function useThemeColor(property: keyof typeof Colors.light & keyof typeof Colors.dark) {
  const theme = useColorScheme() ?? 'light';

  if (theme) {
    return Colors[theme][property];
  } else {
    return Colors.light[property];
  }
}
