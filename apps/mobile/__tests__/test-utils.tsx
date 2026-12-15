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

type TestWrapper = React.ComponentType<PropsWithChildren>;

export const createWrapper = (store: TestStore, OuterWrapper?: TestWrapper) =>
  function Providers({ children }: PropsWithChildren) {
    const content = <Provider store={store}>{children}</Provider>;
    return OuterWrapper ? <OuterWrapper>{content}</OuterWrapper> : content;
  };

export type RenderWithProvidersOptions = Omit<RenderOptions, 'wrapper'> & {
  store?: TestStore;
  /**
   * Optional provider wrapper for router, theme, toast, or i18n providers.
   * Components that only consume hooks can mock those modules at the test boundary instead.
   */
  wrapper?: TestWrapper;
};

export async function renderWithProviders(ui: React.ReactElement, options: RenderWithProvidersOptions = {}) {
  const { store = createTestStore(), wrapper, ...renderOptions } = options;
  const result = await render(ui, { wrapper: createWrapper(store, wrapper), ...renderOptions });

  return {
    store,
    ...result,
  };
}

export const renderWithStore = renderWithProviders;

export const flushPromises = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
