import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { TLink, TUpdateLink } from '@bookmarkly/shared/types';

type TLinkUpdate = TUpdateLink & Pick<TLink, 'id'>;

type LinksState = {
  links: TLink[];
  total: number;
};

const initialState: LinksState = {
  links: [],
  total: 0,
};

export const linksSlice = createSlice({
  name: 'links',
  initialState,
  reducers: {
    setLinks: (state, action: PayloadAction<{ links: TLink[]; count: number }>) => {
      state.links = action.payload.links;
      state.total = action.payload.count;
    },
    addLink: (state, action: PayloadAction<{ link: TLink }>) => {
      state.links.push(action.payload.link);
      state.total++;
    },
    updateLink: (state, action: PayloadAction<{ link: TLinkUpdate }>) => {
      const { id } = action.payload.link;
      if (!id) return;
      state.links = [...state.links].map((link) => {
        return link.id === id ? { ...link, ...action.payload.link } : link;
      });
    },
    deleteLink: (state, action: PayloadAction<{ id: string }>) => {
      const nextLinks = state.links.filter((link) => link.id !== action.payload.id);
      if (nextLinks.length !== state.links.length) {
        state.total = Math.max(0, state.total - 1);
      }
      state.links = nextLinks;
    },
  },
});
