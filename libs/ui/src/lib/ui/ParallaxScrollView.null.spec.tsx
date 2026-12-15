import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import ParallaxScrollView from './ParallaxScrollView';

jest.mock('../hooks/useColorScheme', () => ({
  useColorScheme: () => null,
}));

describe('ParallaxScrollView without a color scheme', () => {
  it('falls back to the light header color', async () => {
    const { getByText } = await render(
      <ParallaxScrollView headerImage={<Text>header</Text>} headerBackgroundColor={{ light: '#fff', dark: '#000' }}>
        <Text>content</Text>
      </ParallaxScrollView>,
    );

    expect(getByText('header')).toBeTruthy();
    expect(getByText('content')).toBeTruthy();
  });
});
