import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { useToast } from 'react-native-toast-notifications';
import { linkServices } from '@bookmarkly/data-access';
import { LinkCommentForm } from '@bookmarkly/features/links';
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

describe('LinkCommentForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('updates the link comment and closes the form', async () => {
    const link = { ...testLink, comments: '' };
    const handleClose = jest.fn();
    const updatedLink = { ...link, comments: 'A new comment' };
    jest.spyOn(linkServices, 'updateLink').mockResolvedValue({ message: 'ok', data: updatedLink });
    const { store, getByPlaceholderText, getByText } = await renderWithStore(
      <LinkCommentForm handleClose={handleClose} link={link} />,
      { store: createTestStore({ links: { links: [link], total: 1 } }) },
    );

    await fireEvent.changeText(getByPlaceholderText('write_your_comment'), 'A new comment');
    await fireEvent.press(getByText('add'));

    await waitFor(() => {
      expect(linkServices.updateLink).toHaveBeenCalledWith(
        link.id,
        expect.objectContaining({ comments: 'A new comment' }),
      );
    });
    expect(handleClose).toHaveBeenCalled();
    expect(store.getState().links.links[0].comments).toBe('A new comment');
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : Link was updated', { type: 'success' });
  });

  it('shows validation errors for a short comment', async () => {
    const link = { ...testLink, comments: '' };
    const handleClose = jest.fn();
    jest.spyOn(linkServices, 'updateLink');
    const { getByPlaceholderText, getByText } = await renderWithStore(
      <LinkCommentForm handleClose={handleClose} link={link} />,
    );

    await fireEvent.changeText(getByPlaceholderText('write_your_comment'), 'a');
    await fireEvent.press(getByText('add'));

    await waitFor(() => {
      expect(getByText('comment_min_length')).toBeTruthy();
    });
    expect(linkServices.updateLink).not.toHaveBeenCalled();
    expect(handleClose).not.toHaveBeenCalled();
  });
});
