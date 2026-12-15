import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { useToast } from 'react-native-toast-notifications';
import { linkServices } from '@bookmarkly/data-access';
import { LinkForm } from './LinkForm';
import { createTestStore, makeLink, renderWithProviders } from '../../../../test-utils';

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

const mockedUseToast = useToast as jest.Mock;
const mockShowToast = jest.fn();

const fillForm = async (
  queries: Awaited<ReturnType<typeof renderWithProviders>>,
  title: string,
  description: string,
) => {
  await fireEvent.changeText(queries.getByPlaceholderText('write_your_title'), title);
  await fireEvent.changeText(queries.getByPlaceholderText('write_your_description'), description);
};

describe('LinkForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates a new link with tags and closes the form', async () => {
    const handleClose = jest.fn();
    const savedLink = makeLink({ id: 'new-link', title: 'New title', description: 'New description', tags: ['tag'] });
    const addSpy = jest.spyOn(linkServices, 'addLink').mockResolvedValue({ message: 'ok', data: savedLink });
    const store = createTestStore();
    const queries = await renderWithProviders(
      <LinkForm handleClose={handleClose} link={makeLink({ tags: [] })} formState="new" />,
      { store },
    );

    await fillForm(queries, 'New title', 'New description');
    await fireEvent.changeText(queries.getByPlaceholderText('write_your_tag'), 'tag');
    await fireEvent.press(queries.getAllByTestId('vector-icon')[0]);
    await fireEvent.press(queries.getByText('add'));

    await waitFor(() => expect(addSpy).toHaveBeenCalled());
    expect(addSpy).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'New title', description: 'New description', tags: ['tag'] }),
    );
    expect(store.getState().links.links).toEqual([savedLink]);
    expect(handleClose).toHaveBeenCalled();
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : Link was saved', { type: 'success' });
    expect(queries.getByPlaceholderText('write_your_title').props['value']).toBe('');
  });

  it('shows an error when creating a link fails', async () => {
    const handleClose = jest.fn();
    jest.spyOn(linkServices, 'addLink').mockRejectedValue(new Error('network'));
    const queries = await renderWithProviders(
      <LinkForm handleClose={handleClose} link={makeLink({ tags: [] })} formState="new" />,
    );

    await fillForm(queries, 'New title', 'New description');
    await fireEvent.press(queries.getByText('add'));

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('[Error] : Link could not be saved', { type: 'error' });
    });
    expect(handleClose).toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('[saveNewLinkCallback]:', expect.any(Error));
  });

  it('validates title and description', async () => {
    const handleClose = jest.fn();
    const addSpy = jest.spyOn(linkServices, 'addLink');
    const queries = await renderWithProviders(
      <LinkForm handleClose={handleClose} link={makeLink({ title: '', description: '', tags: [] })} formState="new" />,
    );

    await fireEvent.press(queries.getByText('add'));

    await waitFor(() => {
      expect(queries.getByText('title_min_length')).toBeTruthy();
      expect(queries.getByText('description_min_length')).toBeTruthy();
    });
    expect(addSpy).not.toHaveBeenCalled();
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('updates an existing link', async () => {
    const handleClose = jest.fn();
    const link = makeLink({ title: 'Old title', description: 'Old description', tags: ['old'] });
    const updatedLink = { ...link, title: 'Updated title', description: 'Updated description', tags: ['old'] };
    const updateSpy = jest.spyOn(linkServices, 'updateLink').mockResolvedValue({ message: 'ok', data: updatedLink });
    const store = createTestStore({ links: { links: [link], total: 1 } });
    const queries = await renderWithProviders(<LinkForm handleClose={handleClose} link={link} formState="edit" />, {
      store,
    });

    await fillForm(queries, 'Updated title', 'Updated description');
    await fireEvent.press(queries.getByText('edit'));

    await waitFor(() => expect(updateSpy).toHaveBeenCalled());
    expect(updateSpy).toHaveBeenCalledWith(link.id, expect.objectContaining({ title: 'Updated title' }));
    expect(store.getState().links.links[0].title).toBe('Updated title');
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : Link was updated', { type: 'success' });
  });

  it('shows an error when updating a link fails', async () => {
    const link = makeLink({ tags: [] });
    jest.spyOn(linkServices, 'updateLink').mockRejectedValue(new Error('network'));
    const queries = await renderWithProviders(<LinkForm handleClose={jest.fn()} link={link} formState="edit" />);

    await fireEvent.press(queries.getByText('edit'));

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('[Error] : Link could not be updated', { type: 'error' });
    });
    expect(console.error).toHaveBeenCalledWith('[updateLinkCallback]:', expect.any(Error));
  });

  it('does not submit when no link is provided', async () => {
    const addSpy = jest.spyOn(linkServices, 'addLink');
    const updateSpy = jest.spyOn(linkServices, 'updateLink');
    const queries = await renderWithProviders(<LinkForm handleClose={jest.fn()} formState="new" />);

    await fillForm(queries, 'A title', 'A description');
    await fireEvent.press(queries.getByText('add'));

    expect(addSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('edits and removes tags', async () => {
    const link = makeLink({ tags: ['one', 'two'] });
    const queries = await renderWithProviders(<LinkForm handleClose={jest.fn()} link={link} formState="edit" />);

    await fireEvent.press(queries.getByText('one'));
    await fireEvent.changeText(queries.getByPlaceholderText('write_your_tag'), 'updated');
    await fireEvent.press(queries.getAllByTestId('material-icon')[0]);

    expect(queries.getByText('updated')).toBeTruthy();
    expect(queries.queryByText('one')).toBeNull();

    await fireEvent.press(queries.getByText('updated'));
    await fireEvent.press(queries.getAllByTestId('vector-icon')[0]);

    expect(queries.queryByText('updated')).toBeNull();
    expect(queries.getByText('two')).toBeTruthy();
  });

  it('ignores empty and duplicate tags', async () => {
    const queries = await renderWithProviders(
      <LinkForm handleClose={jest.fn()} link={makeLink({ tags: ['one'] })} formState="edit" />,
    );

    await fireEvent.press(queries.getAllByTestId('vector-icon')[0]);

    await fireEvent.changeText(queries.getByPlaceholderText('write_your_tag'), 'one');
    await fireEvent.press(queries.getAllByTestId('vector-icon')[0]);

    expect(queries.getByText('one')).toBeTruthy();
    expect(queries.queryByText('oneone')).toBeNull();
  });

  it('shows the tag limit error and does not add more tags', async () => {
    const tags = Array.from({ length: 11 }, (_, index) => `tag-${index}`);
    const queries = await renderWithProviders(
      <LinkForm handleClose={jest.fn()} link={makeLink({ tags })} formState="edit" />,
    );

    expect(queries.getByText('no_more_than_10_tags')).toBeTruthy();
    await fireEvent.changeText(queries.getByPlaceholderText('write_your_tag'), 'another');
    await fireEvent.press(queries.getAllByTestId('vector-icon')[0]);

    expect(queries.queryByText('another')).toBeNull();
  });

  it('closes the form from cancel', async () => {
    const handleClose = jest.fn();
    const queries = await renderWithProviders(
      <LinkForm handleClose={handleClose} link={makeLink()} formState="edit" />,
    );

    await fireEvent.press(queries.getByText('cancel'));

    expect(handleClose).toHaveBeenCalled();
  });
});
