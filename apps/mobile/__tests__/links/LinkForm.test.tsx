import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { useToast } from 'react-native-toast-notifications';
import { linkServices } from '@bookmarkly/data-access';
import { LinkForm } from '@bookmarkly/features/links';
import { createTestStore, renderWithStore } from '../test-utils';
import { testLink } from '../fixtures';

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const mockedUseToast = useToast as jest.Mock;
const mockShowToast = jest.fn();

describe('LinkForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('creates a new link', async () => {
    const handleClose = jest.fn();
    const savedLink = {
      ...testLink,
      id: 'link-2',
      title: 'New title',
      description: 'New description',
      tags: [],
    };
    const addSpy = jest.spyOn(linkServices, 'addLink').mockResolvedValue({ message: 'ok', data: savedLink });
    const { store, getByPlaceholderText, getByText } = await renderWithStore(
      <LinkForm handleClose={handleClose} link={{ ...testLink, tags: [] }} formState="new" />,
      { store: createTestStore() },
    );

    await fireEvent.changeText(getByPlaceholderText('write_your_title'), 'New title');
    await fireEvent.changeText(getByPlaceholderText('write_your_description'), 'New description');
    await fireEvent.press(getByText('add'));

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'New title', description: 'New description', tags: [] }),
      );
    });
    expect(handleClose).toHaveBeenCalled();
    expect(store.getState().links.links).toEqual([savedLink]);
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : Link was saved', { type: 'success' });
  });

  it('requires a title and description', async () => {
    const handleClose = jest.fn();
    const addSpy = jest.spyOn(linkServices, 'addLink');
    const { getByText } = await renderWithStore(
      <LinkForm handleClose={handleClose} link={{ ...testLink, title: '', description: '' }} formState="new" />,
    );

    await fireEvent.press(getByText('add'));

    await waitFor(() => {
      expect(getByText('title_min_length')).toBeTruthy();
      expect(getByText('description_min_length')).toBeTruthy();
    });
    expect(addSpy).not.toHaveBeenCalled();
    expect(handleClose).not.toHaveBeenCalled();
  });
});
