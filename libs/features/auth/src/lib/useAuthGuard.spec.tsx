import { act, renderHook } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { authServices, storeActions } from '@bookmarkly/data-access';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import { useAuthGuard } from './useAuthGuard';
import { createTestStore, createWrapper, makeUser } from '../../test-utils';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;
const mockNavigate = jest.fn();
const user = makeUser();

describe('useAuthGuard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({ navigate: mockNavigate });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs out and redirects to sign-in when there is no token', async () => {
    const store = createTestStore();
    const verifySessionSpy = jest.spyOn(authServices, 'verifySession');
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.checkToken();
    });

    expect(verifySessionSpy).not.toHaveBeenCalled();
    expect(store.getState().user.isLoggedIn).toBe(false);
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
  });

  it('stores the user and navigates to the dashboard for a valid session', async () => {
    const store = createTestStore();
    store.dispatch(storeActions.user.setToken({ token: 'token-1' }));
    jest.spyOn(authServices, 'verifySession').mockResolvedValue({ valid: true, user, token: 'token' });
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.checkToken();
    });

    expect(store.getState().user.user).toEqual(user);
    expect(store.getState().user.isLoggedIn).toBe(true);
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.DASHBOARD);
  });

  it('logs out and redirects for an invalid session', async () => {
    const store = createTestStore();
    store.dispatch(storeActions.user.setToken({ token: 'token-1' }));
    jest.spyOn(authServices, 'verifySession').mockResolvedValue({ valid: false, user: null, token: null });
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.checkToken();
    });

    expect(store.getState().user.token).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
  });

  it('logs out and redirects when session verification fails', async () => {
    const store = createTestStore();
    store.dispatch(storeActions.user.setToken({ token: 'token-1' }));
    jest.spyOn(authServices, 'verifySession').mockRejectedValue(new Error('network'));
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.checkToken();
    });

    expect(console.error).toHaveBeenCalledWith('[checkToken]:', expect.any(Error));
    expect(store.getState().user.token).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
  });

  it('reflects the current login state in checkUser', async () => {
    const store = createTestStore();
    store.dispatch(storeActions.user.setUser({ user }));
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    expect(result.current.checkUser).toBe(true);
  });
});
