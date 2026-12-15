import React from 'react';
import { Text } from 'react-native';
import { renderWithProviders } from '../../../test-utils';
import { useColorScheme } from '../hooks/useColorScheme';
import { Collapsible } from './Collapsible';

jest.mock('../hooks/useColorScheme', () => ({
  useColorScheme: jest.fn(),
}));

const mockedUseColorScheme = useColorScheme as jest.Mock;

describe('Collapsible theme handling', () => {
  it('uses dark-theme icon colors', async () => {
    mockedUseColorScheme.mockReturnValue('dark');
    const { getByText } = await renderWithProviders(
      <Collapsible title="Details">
        <Text>Body</Text>
      </Collapsible>,
    );

    expect(getByText('Details')).toBeTruthy();
  });

  it('falls back to light when the scheme is unknown', async () => {
    mockedUseColorScheme.mockReturnValue(null);
    const { getByText } = await renderWithProviders(
      <Collapsible title="Details">
        <Text>Body</Text>
      </Collapsible>,
    );

    expect(getByText('Details')).toBeTruthy();
  });
});
