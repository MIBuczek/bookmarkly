import { Appearance } from 'react-native';

export const getSystemAppearance = (): 'light' | 'dark' => {
  return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
};
