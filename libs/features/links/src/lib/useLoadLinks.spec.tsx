import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useToast } from 'react-native-toast-notifications';
import { linkServices, storeActions } from '@bookmarkly/data-access';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import { useLoadLinks } from './useLoadLinks';
import { createTestStore, createWrapper, makeLink, makeUser } from '../../test-utils';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
}));

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

const mockedRouter = router as unknown as { replace: jest.Mock };
const mockedUseToast = useToast as jest.Mock;
const mockShowToast = jest.fn();

describe('useLoadLinks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('redirects to sign-in when the user is logged out', async () => {
    const store = createTestStore();
    const { result } = await renderHook(() => useLoadLinks(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.loadLinks();
    });

    expect(mockedRouter.replace).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
  });

  it('loads links into the store when logged in', async () => {
    const links = [makeLink()];
    const store = createTestStore();
    store.dispatch(storeActions.user.setUser({ user: makeUser() }));
    jest.spyOn(linkServices, 'getAllLink').mockResolvedValue({ links, count: links.length });
    const { result } = await renderHook(() => useLoadLinks(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.loadLinks();
    });

    expect(store.getState().links.links).toEqual(links);
    expect(store.getState().links.total).toBe(1);
  });

  it('shows an error toast when loading fails', async () => {
    const store = createTestStore();
    store.dispatch(storeActions.user.setUser({ user: makeUser() }));
    jest.spyOn(linkServices, 'getAllLink').mockRejectedValue(new Error('network'));
    const { result } = await renderHook(() => useLoadLinks(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.loadLinks();
    });

    expect(mockShowToast).toHaveBeenCalledWith('[Error] : Could not load your links', { type: 'error' });
    expect(console.error).toHaveBeenCalledWith('[fetchLinks]:', expect.any(Error));
  });

  it('uses the latest login state after the store changes', async () => {
    const links = [makeLink()];
    const store = createTestStore();
    jest.spyOn(linkServices, 'getAllLink').mockResolvedValue({ links, count: links.length });
    const { result } = await renderHook(() => useLoadLinks(), { wrapper: createWrapper(store) });

    await act(async () => {
      store.dispatch(storeActions.user.setUser({ user: makeUser() }));
    });

    await act(async () => {
      await result.current.loadLinks();
    });

    expect(linkServices.getAllLink).toHaveBeenCalled();
    expect(store.getState().links.links).toEqual(links);
  });
});
