import { linksMock } from '../mocks/links';
import { linksSlice } from './links';

const initialState = linksSlice.getInitialState();

describe('linksSlice', () => {
  it('sets links and total', () => {
    const state = linksSlice.reducer(
      initialState,
      linksSlice.actions.setLinks({ links: linksMock, count: linksMock.length }),
    );

    expect(state.links).toEqual(linksMock);
    expect(state.total).toBe(linksMock.length);
  });

  it('adds a link and increments the total', () => {
    const withLinks = linksSlice.reducer(
      initialState,
      linksSlice.actions.setLinks({ links: linksMock, count: linksMock.length }),
    );
    const newLink = { ...linksMock[0], id: '4' };
    const state = linksSlice.reducer(withLinks, linksSlice.actions.addLink({ link: newLink }));

    expect(state.links).toHaveLength(linksMock.length + 1);
    expect(state.links[state.links.length - 1]).toEqual(newLink);
    expect(state.total).toBe(linksMock.length + 1);
  });

  it('updates a link', () => {
    const withLinks = linksSlice.reducer(
      initialState,
      linksSlice.actions.setLinks({ links: linksMock, count: linksMock.length }),
    );
    const state = linksSlice.reducer(
      withLinks,
      linksSlice.actions.updateLink({ link: { id: linksMock[0].id, title: 'Updated title' } }),
    );

    expect(state.links[0].title).toBe('Updated title');
    expect(state.total).toBe(linksMock.length);
  });

  it('deletes a link and decrements the total', () => {
    const withLinks = linksSlice.reducer(
      initialState,
      linksSlice.actions.setLinks({ links: linksMock, count: linksMock.length }),
    );
    const state = linksSlice.reducer(withLinks, linksSlice.actions.deleteLink({ id: linksMock[0].id }));

    expect(state.links).toHaveLength(linksMock.length - 1);
    expect(state.links.find((link) => link.id === linksMock[0].id)).toBeUndefined();
    expect(state.total).toBe(linksMock.length - 1);
  });

  it('does not change links when updating an unknown id', () => {
    const withLinks = linksSlice.reducer(
      initialState,
      linksSlice.actions.setLinks({ links: linksMock, count: linksMock.length }),
    );
    const state = linksSlice.reducer(
      withLinks,
      linksSlice.actions.updateLink({ link: { id: 'missing', title: 'Ignored' } }),
    );

    expect(state.links).toEqual(withLinks.links);
    expect(state.total).toBe(withLinks.total);
  });

  it('ignores an update without an id', () => {
    const withLinks = linksSlice.reducer(
      initialState,
      linksSlice.actions.setLinks({ links: linksMock, count: linksMock.length }),
    );
    const state = linksSlice.reducer(withLinks, linksSlice.actions.updateLink({ link: { title: 'No id' } as any }));

    expect(state.links).toEqual(withLinks.links);
    expect(state.total).toBe(withLinks.total);
  });

  it('does not decrement the total when deleting an unknown id', () => {
    const withLinks = linksSlice.reducer(
      initialState,
      linksSlice.actions.setLinks({ links: linksMock, count: linksMock.length }),
    );
    const state = linksSlice.reducer(withLinks, linksSlice.actions.deleteLink({ id: 'missing' }));

    expect(state.links).toEqual(withLinks.links);
    expect(state.total).toBe(withLinks.total);
  });
});
