import { IconSymbol } from '../ui/IconSymbol';
import { baseColors } from '@bookmarkly/shared/utils';
import { TouchableOpacity } from 'react-native';
import React from 'react';
import { SFSymbols6_0 } from 'sf-symbols-typescript';

export default function FontButton({
  icon,
  onPress,
  disabled,
  testID,
}: Readonly<{ icon: SFSymbols6_0; disabled: boolean; onPress: () => void; testID?: string }>) {
  return (
    <TouchableOpacity
      className={'border-primary-500 rounded-md border p-2 disabled:bg-gray-600'}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
    >
      <IconSymbol name={icon} color={baseColors.colors.dark['600']} size={14} />
    </TouchableOpacity>
  );
}
