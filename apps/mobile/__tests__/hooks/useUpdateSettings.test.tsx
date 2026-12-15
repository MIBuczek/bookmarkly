import { act, renderHook } from '@testing-library/react-native';
import { useToast } from 'react-native-toast-notifications';
import { userServices, userSlice } from '@bookmarkly/data-access';
import { useUpdateSettings } from '@/hooks/useUpdateSettings';
import { createTestStore, createWrapper } from '../test-utils';
import { testSettings, testUser } from '../fixtures';

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

const mockedUseToast = useToast as jest.Mock;
const mockShowToast = jest.fn();

describe('useUpdateSettings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('updates settings through the service and the store', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), user: testUser, isLoggedIn: true },
    });
    jest.spyOn(userServices, 'updateUserSettings').mockResolvedValue({ message: 'ok' });
    const { result } = await renderHook(() => useUpdateSettings(), { wrapper: createWrapper(store) });

    expect(result.current.getSelectedSettings('fontSize')).toBe(testSettings.fontSize);

    await act(async () => {
      await result.current.updateSettings({ ...testSettings, fontSize: 20 });
    });

    expect(userServices.updateUserSettings).toHaveBeenCalledWith({
      settings: { ...testSettings, fontSize: 20 },
    });
    expect(store.getState().user.user?.settings.fontSize).toBe(20);
    expect(mockShowToast).toHaveBeenCalledWith('Settings updated successfully', { type: 'success' });
  });

  it('shows an error toast when the update fails', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), user: testUser, isLoggedIn: true },
    });
    jest.spyOn(userServices, 'updateUserSettings').mockRejectedValue(new Error('network'));
    const { result } = await renderHook(() => useUpdateSettings(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.updateSettings({ ...testSettings, fontSize: 20 });
    });

    expect(store.getState().user.user?.settings.fontSize).toBe(testSettings.fontSize);
    expect(mockShowToast).toHaveBeenCalledWith('[Error] : Could not update settings', { type: 'error' });
  });

  it('does nothing when there is no user', async () => {
    const store = createTestStore();
    const updateSpy = jest.spyOn(userServices, 'updateUserSettings');
    const { result } = await renderHook(() => useUpdateSettings(), { wrapper: createWrapper(store) });

    await act(async () => {
      await result.current.updateSettings({ ...testSettings, fontSize: 20 });
    });

    expect(updateSpy).not.toHaveBeenCalled();
  });
});
