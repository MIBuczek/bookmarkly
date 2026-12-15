import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { useToast } from 'react-native-toast-notifications';
import { linkServices } from '@bookmarkly/data-access';
import { LinkCommentForm } from './LinkCommentForm';
import { createTestStore, makeLink, renderWithProviders } from '../../../../test-utils';

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

const mockedUseToast = useToast as jest.Mock;
const mockShowToast = jest.fn();

describe('LinkCommentForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('adds a comment and closes the form', async () => {
    const handleClose = jest.fn();
    const link = makeLink({ comments: '' });
    const updatedLink = { ...link, comments: 'A new comment' };
    const updateSpy = jest.spyOn(linkServices, 'updateLink').mockResolvedValue({ message: 'ok', data: updatedLink });
    const store = createTestStore({ links: { links: [link], total: 1 } });
    const queries = await renderWithProviders(<LinkCommentForm handleClose={handleClose} link={link} />, { store });

    expect(queries.getByText('add_your_personal_comment')).toBeTruthy();
    await fireEvent.changeText(queries.getByPlaceholderText('write_your_comment'), 'A new comment');
    await fireEvent.press(queries.getByText('add'));

    await waitFor(() => expect(updateSpy).toHaveBeenCalled());
    expect(updateSpy).toHaveBeenCalledWith(link.id, expect.objectContaining({ comments: 'A new comment' }));
    expect(store.getState().links.links[0].comments).toBe('A new comment');
    expect(handleClose).toHaveBeenCalled();
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : Link was updated', { type: 'success' });
  });

  it('edits an existing comment', async () => {
    const handleClose = jest.fn();
    const link = makeLink({ comments: 'Old comment' });
    const updateSpy = jest.spyOn(linkServices, 'updateLink').mockResolvedValue({
      message: 'ok',
      data: { ...link, comments: 'Updated comment' },
    });
    const queries = await renderWithProviders(<LinkCommentForm handleClose={handleClose} link={link} />);

    expect(queries.getByText('edit_your_personal_comment')).toBeTruthy();
    expect(queries.getByText('edit')).toBeTruthy();
    expect(queries.getByPlaceholderText('write_your_comment').props['value']).toBe('Old comment');

    await fireEvent.changeText(queries.getByPlaceholderText('write_your_comment'), 'Updated comment');
    await fireEvent.press(queries.getByText('edit'));

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(link.id, expect.objectContaining({ comments: 'Updated comment' })),
    );
  });

  it('shows validation errors for a short comment', async () => {
    const handleClose = jest.fn();
    const updateSpy = jest.spyOn(linkServices, 'updateLink');
    const queries = await renderWithProviders(
      <LinkCommentForm handleClose={handleClose} link={makeLink({ comments: '' })} />,
    );

    await fireEvent.changeText(queries.getByPlaceholderText('write_your_comment'), 'a');
    await fireEvent.press(queries.getByText('add'));

    await waitFor(() => expect(queries.getByText('comment_min_length')).toBeTruthy());
    expect(updateSpy).not.toHaveBeenCalled();
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('shows an error when updating the comment fails', async () => {
    const handleClose = jest.fn();
    jest.spyOn(linkServices, 'updateLink').mockRejectedValue(new Error('network'));
    const queries = await renderWithProviders(
      <LinkCommentForm handleClose={handleClose} link={makeLink({ comments: '' })} />,
    );

    await fireEvent.changeText(queries.getByPlaceholderText('write_your_comment'), 'A new comment');
    await fireEvent.press(queries.getByText('add'));

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('[Error] : Comment could not be added', { type: 'error' });
    });
    expect(handleClose).toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('[onSubmit - ADD COMMENT ]:', expect.any(Error));
  });

  it('does nothing when no link is provided', async () => {
    const handleClose = jest.fn();
    const updateSpy = jest.spyOn(linkServices, 'updateLink');
    const queries = await renderWithProviders(<LinkCommentForm handleClose={handleClose} />);

    await fireEvent.changeText(queries.getByPlaceholderText('write_your_comment'), 'A comment');
    await fireEvent.press(queries.getByText('add'));

    expect(updateSpy).not.toHaveBeenCalled();
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('closes the form from cancel', async () => {
    const handleClose = jest.fn();
    const queries = await renderWithProviders(<LinkCommentForm handleClose={handleClose} link={makeLink()} />);

    await fireEvent.press(queries.getByText('cancel'));

    expect(handleClose).toHaveBeenCalled();
  });
});
