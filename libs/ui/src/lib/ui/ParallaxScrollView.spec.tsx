import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import ParallaxScrollView from './ParallaxScrollView';

describe('ParallaxScrollView', () => {
  it('renders the header image and content', async () => {
    const { getByText } = await render(
      <ParallaxScrollView headerImage={<Text>header</Text>} headerBackgroundColor={{ light: '#fff', dark: '#000' }}>
        <Text>content</Text>
      </ParallaxScrollView>,
    );

    expect(getByText('header')).toBeTruthy();
    expect(getByText('content')).toBeTruthy();
  });
});
