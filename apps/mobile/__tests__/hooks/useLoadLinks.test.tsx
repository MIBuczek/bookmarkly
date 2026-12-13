import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useToast } from 'react-native-toast-notifications';
import { linkServices, linksMock, userSlice } from '@bookmarkly/data-access';
import { useLoadLinks } from '@bookmarkly/features/links';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import { createTestStore, createWrapper } from '../test-utils';

jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
  },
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
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('redirects to sign-in when the user is logged out', async () => {
    const store = createTestStore();
    const { result } = await renderHook(() => useLoadLinks(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.loadLinks();
    });

    expect(mockedRouter.replace).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
  });

  it('loads links into the store when logged in', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), isLoggedIn: true },
    });
    jest.spyOn(linkServices, 'getAllLink').mockResolvedValue({ links: linksMock, count: linksMock.length });
    const { result } = await renderHook(() => useLoadLinks(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.loadLinks();
    });

    expect(store.getState().links.links).toEqual(linksMock);
    expect(store.getState().links.total).toBe(linksMock.length);
  });

  it('shows an error toast when loading fails', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), isLoggedIn: true },
    });
    jest.spyOn(linkServices, 'getAllLink').mockRejectedValue(new Error('network'));
    const { result } = await renderHook(() => useLoadLinks(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.loadLinks();
    });

    expect(mockShowToast).toHaveBeenCalledWith('[Error] : Could not load your links', { type: 'error' });
  });
});
