import React from 'react';
import { Text, type TextProps } from 'react-native';
import { twMerge } from 'tailwind-merge';
import { RootState, useAppSelector } from '@bookmarkly/data-access';
import { getFontFamily, getFontSize, getTextStyle, TextSize, TextType } from './text-styles';

export type ThemedTextProps = TextProps & {
  type?: TextType;
  size: TextSize;
  className?: string;
};

export function ThemedText({ style, className, type = 'default', size, ...rest }: ThemedTextProps) {
  const { user } = useAppSelector(({ user }: RootState) => user);

  return (
    <Text
      className={twMerge(getTextStyle(type), className)}
      {...rest}
      style={{ fontFamily: getFontFamily(type), fontSize: getFontSize(size, user?.settings.fontSize || 14) }}
    />
  );
}
