import React from 'react';
import NotFoundScreen from '@/screens/NotFound';
import { renderWithProviders } from '../test-utils';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  Stack: {
    Screen: () => null,
  },
}));

describe('NotFoundScreen', () => {
  it('renders the not-found message and home link', async () => {
    const { getByText } = await renderWithProviders(<NotFoundScreen />);

    expect(getByText('not_found')).toBeTruthy();
    expect(getByText('go_to_home')).toBeTruthy();
  });
});
