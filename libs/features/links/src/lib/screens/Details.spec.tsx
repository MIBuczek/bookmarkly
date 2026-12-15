import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useLocalSearchParams } from 'expo-router/build/hooks';
import { useToast } from 'react-native-toast-notifications';
import { linkServices } from '@bookmarkly/data-access';
import DetailsScreen from './Details';
import { createTestStore, makeLink, renderWithProviders } from '../../../test-utils';

jest.mock('expo-router', () => {
  const React = require('react');
  const { Pressable } = require('react-native');

  return {
    router: { back: jest.fn() },
    Link: ({ children, onPress, ...props }: { children?: React.ReactNode; onPress?: () => void }) =>
      React.createElement(Pressable, { ...props, onPress }, children),
  };
});

jest.mock('expo-router/build/hooks', () => ({
  useLocalSearchParams: jest.fn(),
}));

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

jest.mock('@bookmarkly/ui', () => {
  const actual = jest.requireActual('@bookmarkly/ui');
  const React = require('react');
  const { Pressable, View } = require('react-native');

  return {
    ...actual,
    ActionButton: ({ onPress, children }: { onPress: () => void; children?: React.ReactNode }) =>
      React.createElement(Pressable, { testID: 'details-actions', onPress }, children),
    BottomSheet: ({ visible, children }: { visible?: boolean; children?: React.ReactNode }) =>
      visible ? React.createElement(View, { testID: 'bottom-sheet' }, children) : null,
    ModalBackDrop: ({ visible, children }: { visible?: boolean; children?: React.ReactNode }) =>
      visible ? React.createElement(View, { testID: 'delete-modal' }, children) : null,
  };
});

jest.mock('../components/forms/LinkCommentForm', () => {
  const React = require('react');
  const { Text } = require('react-native');

  return { LinkCommentForm: () => React.createElement(Text, null, 'comment-form') };
});

jest.mock('../components/forms/LinkForm', () => {
  const React = require('react');
  const { Text } = require('react-native');

  return { LinkForm: () => React.createElement(Text, null, 'link-form') };
});

const mockedRouter = router as unknown as { back: jest.Mock };
const mockedUseLocalSearchParams = useLocalSearchParams as jest.Mock;
const mockedUseToast = useToast as jest.Mock;
const mockShowToast = jest.fn();
const link = makeLink();

const renderDetails = (store = createTestStore({ links: { links: [link], total: 1 } })) =>
  renderWithProviders(<DetailsScreen />, { store });

describe('DetailsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseLocalSearchParams.mockReturnValue({ id: link.id });
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders link metadata and tags', async () => {
    const { getByText } = await renderDetails();

    expect(getByText('Example')).toBeTruthy();
    expect(getByText('An example link')).toBeTruthy();
    expect(getByText('Author : Jane Doe')).toBeTruthy();
    expect(getByText('Source : Example')).toBeTruthy();
    expect(getByText('example')).toBeTruthy();
    expect(getByText('not_added_yet')).toBeTruthy();
  });

  it('renders existing comments', async () => {
    const commented = makeLink({ comments: 'A personal note' });
    const { getByText } = await renderDetails(createTestStore({ links: { links: [commented], total: 1 } }));

    expect(getByText('A personal note')).toBeTruthy();
  });

  it('handles a missing link gracefully', async () => {
    mockedUseLocalSearchParams.mockReturnValue({ id: 'missing' });
    const store = createTestStore({ links: { links: [link], total: 1 } });
    const { getByRole, getByText } = await renderDetails(store);

    expect(getByText('Source : N/A')).toBeTruthy();
    expect(getByText('not_added_yet')).toBeTruthy();

    await fireEvent(getByRole('switch'), 'valueChange', true);

    expect(store.getState().links.links[0].read).toBe(false);
  });

  it('does not delete when the selected link is missing', async () => {
    mockedUseLocalSearchParams.mockReturnValue({ id: 'missing' });
    const deleteSpy = jest.spyOn(linkServices, 'deleteLink');
    const { getByTestId, getByText } = await renderDetails();

    await fireEvent.press(getByTestId('details-actions'));
    await fireEvent.press(getByText('delete'));
    await fireEvent.press(getByText('delete'));

    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it('updates the read state', async () => {
    const store = createTestStore({ links: { links: [link], total: 1 } });
    const { getByRole } = await renderDetails(store);

    await fireEvent(getByRole('switch'), 'valueChange', true);

    expect(store.getState().links.links[0].read).toBe(true);
  });

  it('opens the comment and edit sheets from the action sheet', async () => {
    const { getByTestId, getByText } = await renderDetails();

    await fireEvent.press(getByTestId('details-actions'));
    await fireEvent.press(getByText('add'));
    expect(getByText('comment-form')).toBeTruthy();

    await fireEvent.press(getByTestId('details-actions'));
    await fireEvent.press(getByText('edit'));
    expect(getByText('link-form')).toBeTruthy();
  });

  it('deletes a link, navigates back, and shows success', async () => {
    const store = createTestStore({ links: { links: [link], total: 1 } });
    const deleteSpy = jest.spyOn(linkServices, 'deleteLink').mockResolvedValue(undefined);
    const { getByTestId, getByText } = await renderDetails(store);

    await fireEvent.press(getByTestId('details-actions'));
    await fireEvent.press(getByText('delete'));
    await fireEvent.press(getByText('delete'));

    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith(link.id));
    expect(store.getState().links.links).toEqual([]);
    expect(mockedRouter.back).toHaveBeenCalled();
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : Link was deleted', { type: 'success' });
  });

  it('shows an error when deletion fails', async () => {
    const store = createTestStore({ links: { links: [link], total: 1 } });
    jest.spyOn(linkServices, 'deleteLink').mockRejectedValue(new Error('network'));
    const { getByTestId, getByText } = await renderDetails(store);

    await fireEvent.press(getByTestId('details-actions'));
    await fireEvent.press(getByText('delete'));
    await fireEvent.press(getByText('delete'));

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('[Error] : Could not delete selected link', { type: 'error' });
    });
    expect(store.getState().links.links).toEqual([link]);
    expect(mockedRouter.back).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('[handleDeletePress]', expect.any(Error));
  });

  it('cancels deletion', async () => {
    const { getByTestId, getByText, queryByText } = await renderDetails();

    await fireEvent.press(getByTestId('details-actions'));
    await fireEvent.press(getByText('delete'));
    await fireEvent.press(getByText('cancel'));

    expect(queryByText('delete_item')).toBeNull();
  });

  it('navigates back from the header', async () => {
    const { getAllByTestId } = await renderDetails();

    await fireEvent.press(getAllByTestId('vector-icon')[0]);

    expect(mockedRouter.back).toHaveBeenCalled();
  });
});
