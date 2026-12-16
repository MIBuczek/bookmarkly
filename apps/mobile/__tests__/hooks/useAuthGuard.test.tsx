import { act, renderHook } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { authServices, userSlice } from '@bookmarkly/data-access';
import { useAuthGuard } from '@bookmarkly/features/auth';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import { createTestStore, createWrapper } from '../test-utils';
import { testUser } from '../fixtures';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;
const mockNavigate = jest.fn();

describe('useAuthGuard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({ navigate: mockNavigate });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('logs out and redirects when there is no token', async () => {
    const store = createTestStore();
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.checkToken();
    });

    expect(store.getState().user.isLoggedIn).toBe(false);
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
  });

  it('restores the session when the token is valid', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), token: 'token' },
    });
    jest.spyOn(authServices, 'verifySession').mockResolvedValue({ valid: true, user: testUser, token: 'token' });
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.checkToken();
    });

    expect(store.getState().user.user).toEqual(testUser);
    expect(store.getState().user.isLoggedIn).toBe(true);
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.DASHBOARD);
  });

  it('logs out when the session is invalid', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), token: 'token', isLoggedIn: true },
    });
    jest.spyOn(authServices, 'verifySession').mockResolvedValue({ valid: false, user: null, token: null });
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.checkToken();
    });

    expect(store.getState().user.isLoggedIn).toBe(false);
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
  });

  it('logs out when verification fails', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), token: 'token', isLoggedIn: true },
    });
    jest.spyOn(authServices, 'verifySession').mockRejectedValue(new Error('network'));
    const { result } = await renderHook(() => useAuthGuard(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.checkToken();
    });

    expect(store.getState().user.isLoggedIn).toBe(false);
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
  });
});
