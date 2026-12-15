import React, { PropsWithChildren } from 'react';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, RenderOptions } from '@testing-library/react-native';
import { linksSlice, userSlice } from '@bookmarkly/data-access';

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

export async function renderWithProviders(
  ui: React.ReactElement,
  options: Omit<RenderOptions, 'wrapper'> & { store?: TestStore } = {},
) {
  const { store = createTestStore(), ...renderOptions } = options;

  return {
    store,
    ...(await render(ui, {
      wrapper: ({ children }: PropsWithChildren) => <Provider store={store}>{children}</Provider>,
      ...renderOptions,
    })),
  };
}
