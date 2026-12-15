import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import LinkItem from './LinkItem';
import { createTestStore, makeLink, renderWithProviders } from '../../../test-utils';

jest.mock('expo-router', () => {
  const React = require('react');
  const { Pressable } = require('react-native');

  return {
    router: { push: jest.fn() },
    Link: ({ children, onPress, ...props }: { children?: React.ReactNode; onPress?: () => void }) =>
      React.createElement(Pressable, { ...props, onPress }, children),
  };
});

jest.mock('@bookmarkly/ui', () => {
  const actual = jest.requireActual('@bookmarkly/ui');
  const React = require('react');
  const { View } = require('react-native');

  return {
    ...actual,
    BottomSheet: ({ visible, children }: { visible?: boolean; children?: React.ReactNode }) =>
      visible ? React.createElement(View, { testID: 'action-sheet' }, children) : null,
    ModalBackDrop: ({ visible, children }: { visible?: boolean; children?: React.ReactNode }) =>
      visible ? React.createElement(View, { testID: 'delete-modal' }, children) : null,
  };
});

const mockedRouter = router as unknown as { push: jest.Mock };

describe('LinkItem', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the link title, description, and first three tags', async () => {
    const link = makeLink({ tags: ['one', 'two', 'three', 'four'] });
    const { getByText, queryByText } = await renderWithProviders(<LinkItem link={link} />, {
      store: createTestStore({ links: { links: [link], total: 1 } }),
    });

    expect(getByText('Example')).toBeTruthy();
    expect(getByText('An example link')).toBeTruthy();
    expect(getByText('one')).toBeTruthy();
    expect(getByText('two')).toBeTruthy();
    expect(getByText('three')).toBeTruthy();
    expect(queryByText('four')).toBeNull();
  });

  it('navigates to link details', async () => {
    const link = makeLink();
    const { getAllByTestId } = await renderWithProviders(<LinkItem link={link} />);

    await fireEvent.press(getAllByTestId('symbol-view')[0]);

    expect(mockedRouter.push).toHaveBeenCalledWith({
      pathname: APP_ROUTES.DETAILS,
      params: { id: link.id },
    });
  });

  it('opens the action sheet and deletes the link after confirmation', async () => {
    const link = makeLink();
    const store = createTestStore({ links: { links: [link], total: 1 } });
    const { getByText, queryByText } = await renderWithProviders(<LinkItem link={link} />, { store });

    await fireEvent.press(getByText('Example'));
    expect(getByText('redirect_to_page')).toBeTruthy();
    await fireEvent.press(getByText('delete'));
    expect(getByText('delete_item')).toBeTruthy();

    await fireEvent.press(getByText('delete'));

    expect(store.getState().links.links).toEqual([]);
    expect(store.getState().links.total).toBe(0);
    expect(queryByText('delete_item')).toBeTruthy();
  });

  it('cancels deletion and keeps the link', async () => {
    const link = makeLink();
    const store = createTestStore({ links: { links: [link], total: 1 } });
    const { getByText, queryByText } = await renderWithProviders(<LinkItem link={link} />, { store });

    await fireEvent.press(getByText('Example'));
    await fireEvent.press(getByText('delete'));
    await fireEvent.press(getByText('cancel'));

    expect(queryByText('delete_item')).toBeNull();
    expect(store.getState().links.links).toEqual([link]);
  });
});
