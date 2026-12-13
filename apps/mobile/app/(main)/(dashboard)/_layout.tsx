import { Stack } from 'expo-router';
import React from 'react';
import { Colors } from '@bookmarkly/shared/utils';
import { useColorScheme } from '@bookmarkly/ui';

export default function DashboardLayout() {
  const colorScheme = useColorScheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: {
          backgroundColor: Colors[colorScheme ?? 'light'].background,
        },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="details" />
    </Stack>
  );
}
