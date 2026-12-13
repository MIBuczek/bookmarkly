import React from 'react';
import { ThemedText } from '@bookmarkly/ui';
import { renderWithStore } from './test-utils';

describe('test environment', () => {
  it('renders a component from the UI library', async () => {
    const { getByText } = await renderWithStore(<ThemedText size="md">Hello bookmarkly</ThemedText>);

    expect(getByText('Hello bookmarkly')).toBeTruthy();
  });
});
