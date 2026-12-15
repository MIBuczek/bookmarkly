import React, { PropsWithChildren } from 'react';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, RenderOptions } from '@testing-library/react-native';
import { linksSlice, userSlice } from '@bookmarkly/data-access';
import { TLink, TUser } from '@bookmarkly/shared/types';

const rootReducer = combineReducers({
  user: userSlice.reducer,
  links: linksSlice.reducer,
});

export type TestRootState = ReturnType<typeof rootReducer>;

export const createTestStore = (preloadedState?: Partial<TestRootState>) =>
  configureStore({
    reducer: rootReducer,
    preloadedState,
  });

export type TestStore = ReturnType<typeof createTestStore>;

export const createWrapper = (store: TestStore) =>
  function Providers({ children }: PropsWithChildren) {
    return <Provider store={store}>{children}</Provider>;
  };

export async function renderWithProviders(
  ui: React.ReactElement,
  options: Omit<RenderOptions, 'wrapper'> & { store?: TestStore } = {},
) {
  const { store = createTestStore(), ...renderOptions } = options;

  return {
    store,
    ...(await render(ui, { wrapper: createWrapper(store), ...renderOptions })),
  };
}

export const makeUser = (overrides: Partial<TUser> = {}): TUser => ({
  id: 'user-1',
  phone: '+48123456789',
  tokenVersion: 1,
  email: 'jane@example.com',
  name: 'Jane Doe',
  settings: {
    avatar: 'Ryker',
    fontSize: 16,
    notification: 'granted' as never,
    appearance: 'light',
    language: 'en',
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

export const makeLink = (overrides: Partial<TLink> = {}): TLink => ({
  id: 'link-1',
  userPhone: '+48123456789',
  url: 'https://example.com',
  title: 'Example',
  description: 'An example link',
  image: '',
  logo: '',
  author: 'Jane Doe',
  source: 'Example',
  tags: ['example'],
  read: false,
  comments: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});
