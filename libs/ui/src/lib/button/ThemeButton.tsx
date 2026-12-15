import { IconSymbol } from '../ui/IconSymbol';
import React from 'react';
import { TouchableOpacity } from 'react-native';
import { SFSymbols6_0 } from 'sf-symbols-typescript';

export default function ThemeButton({
  icon,
  active,
  onPress,
  testID,
}: Readonly<{
  icon: SFSymbols6_0;
  active: boolean;
  onPress: () => void;
  testID?: string;
}>) {
  return (
    <TouchableOpacity
      className={`border-dark-400 rounded-full border p-2 ${active ? 'bg-dark-600' : 'bg-transparent'}`}
      onPress={onPress}
      testID={testID}
    >
      <IconSymbol name={icon} color={active ? '#FFF' : '#4b5563'} size={14} />
    </TouchableOpacity>
  );
}
