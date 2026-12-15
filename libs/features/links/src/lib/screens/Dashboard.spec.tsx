import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import DashboardScreen from './Dashboard';
import { useLoadLinks } from '../useLoadLinks';
import { createTestStore, makeLink, renderWithProviders } from '../../../test-utils';

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

jest.mock('../useLoadLinks', () => ({
  useLoadLinks: jest.fn(),
}));

jest.mock('../components/LinkItem', () => {
  const React = require('react');
  const { Text } = require('react-native');

  return {
    __esModule: true,
    default: ({ link }: { link: { title: string } }) => React.createElement(Text, null, link.title),
  };
});

jest.mock('../components/forms/NewLinkForm', () => {
  const React = require('react');
  const { Text } = require('react-native');

  return {
    NewLinkForm: ({ visible }: { visible: boolean }) =>
      visible ? React.createElement(Text, { testID: 'new-link-form' }, 'new-link-form') : null,
  };
});

const mockedUseLoadLinks = useLoadLinks as jest.Mock;
const mockLoadLinks = jest.fn();

const unreadLink = makeLink({ id: 'unread-1', title: 'Alpha article', tags: ['react'] });
const readLink = makeLink({ id: 'read-1', title: 'Beta article', tags: ['typescript'], read: true });

describe('DashboardScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseLoadLinks.mockReturnValue({ loadLinks: mockLoadLinks });
  });

  it('renders the empty state and toggles the add-link sheet', async () => {
    const { getByText, queryByTestId } = await renderWithProviders(<DashboardScreen />);

    expect(getByText('nothing_here')).toBeTruthy();
    expect(getByText('saved_links')).toBeTruthy();
    await fireEvent.press(getByText('add_link'));
    expect(queryByTestId('new-link-form')).toBeTruthy();

    await fireEvent.press(getByText('add_link'));
    expect(queryByTestId('new-link-form')).toBeNull();
  });

  it('loads links on mount', async () => {
    await renderWithProviders(<DashboardScreen />);

    await waitFor(() => expect(mockLoadLinks).toHaveBeenCalledTimes(1));
  });

  it('filters read and unread links and toggles a filter off', async () => {
    const store = createTestStore({ links: { links: [unreadLink, readLink], total: 2 } });
    const { getByText, queryByText } = await renderWithProviders(<DashboardScreen />, { store });

    expect(getByText('Alpha article')).toBeTruthy();
    expect(getByText('Beta article')).toBeTruthy();

    await fireEvent.press(getByText('unread'));
    expect(getByText('Alpha article')).toBeTruthy();
    expect(queryByText('Beta article')).toBeNull();

    await fireEvent.press(getByText('unread'));
    expect(getByText('Beta article')).toBeTruthy();

    await fireEvent.press(getByText('read'));
    expect(queryByText('Alpha article')).toBeNull();
    expect(getByText('Beta article')).toBeTruthy();

    await fireEvent.press(getByText('read'));
    expect(getByText('Alpha article')).toBeTruthy();
  });

  it('searches by title and tag and shows the empty result state', async () => {
    const store = createTestStore({ links: { links: [unreadLink, readLink], total: 2 } });
    const { getAllByTestId, getByPlaceholderText, getByText, queryByText } = await renderWithProviders(
      <DashboardScreen />,
      { store },
    );

    await fireEvent.press(getAllByTestId('vector-icon')[0]);
    const search = getByPlaceholderText('Search');

    await fireEvent.changeText(search, 'alpha');
    expect(getByText('Alpha article')).toBeTruthy();
    expect(queryByText('Beta article')).toBeNull();

    await fireEvent.changeText(search, 'typescript');
    expect(getByText('Beta article')).toBeTruthy();
    expect(queryByText('Alpha article')).toBeNull();

    await fireEvent.changeText(search, 'missing');
    expect(getByText('nothing_here')).toBeTruthy();
  });

  it('opens the add-link sheet when links exist', async () => {
    const store = createTestStore({ links: { links: [unreadLink], total: 1 } });
    const { getByText, queryByTestId } = await renderWithProviders(<DashboardScreen />, { store });

    await fireEvent.press(getByText('add_link'));

    expect(queryByTestId('new-link-form')).toBeTruthy();
  });
});
