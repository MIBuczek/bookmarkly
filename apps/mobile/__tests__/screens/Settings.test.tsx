import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { createAvatar } from '@dicebear/core';
import { userSlice } from '@bookmarkly/data-access';
import { APP_ROUTES, AVATARS_OPTIONS } from '@bookmarkly/shared/utils';
import SettingScreen from '@/screens/Settings';
import { makeUser } from '../fixtures';
import { createTestStore, renderWithProviders } from '../test-utils';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
}));

jest.mock('react-native-svg', () => {
  const actual = jest.requireActual('react-native-svg');
  return { ...actual, SvgUri: () => null };
});

const mockUpdateSettings = jest.fn();

jest.mock('@/hooks/useUpdateSettings', () => ({
  useUpdateSettings: () => ({
    getSelectedSettings: () => undefined,
    updateSettings: mockUpdateSettings,
  }),
}));

const mockedRouter = router as unknown as { navigate: jest.Mock };
const mockedCreateAvatar = createAvatar as jest.Mock;

const createUser = (avatar: string = AVATARS_OPTIONS[1].seed ?? '') =>
  makeUser({ settings: { ...makeUser().settings, avatar } });

const renderSettings = (user = createUser()) =>
  renderWithProviders(<SettingScreen />, {
    store: createTestStore({ user: { ...userSlice.getInitialState(), user, isLoggedIn: true } }),
  });

describe('SettingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateSettings.mockResolvedValue(undefined);
  });

  it('initializes the avatar from settings and opens every settings sheet', async () => {
    const { getByTestId, getByText, queryByTestId } = await renderSettings();

    expect(mockedCreateAvatar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ seed: AVATARS_OPTIONS[1].seed }),
    );

    await fireEvent.press(getByTestId('avatar-editor'));
    expect(getByText('avatars_preview_text')).toBeTruthy();
    await fireEvent.press(getByText('close'));
    expect(queryByTestId('bottom-sheet-backdrop')).toBeNull();

    await fireEvent.press(getByTestId('avatar-editor'));
    await fireEvent.press(getByTestId(`avatar-${AVATARS_OPTIONS[2].seed}`));
    await fireEvent.press(getByText('apply'));
    expect(mockUpdateSettings).toHaveBeenCalledWith({ avatar: AVATARS_OPTIONS[2].seed });
    expect(queryByTestId('bottom-sheet-backdrop')).toBeNull();

    for (const [option, preview] of [
      ['notification', 'notification_preview_text'],
      ['appearance', 'appearance_preview_text'],
      ['language', 'language_preview_text'],
      ['storage', 'storage_preview_text'],
    ]) {
      await fireEvent.press(getByText(option));
      expect(getByText(preview)).toBeTruthy();
      await fireEvent.press(getByTestId('bottom-sheet-backdrop'));
      expect(queryByTestId('bottom-sheet-backdrop')).toBeNull();
    }
  });

  it('falls back to the first avatar option', async () => {
    mockedCreateAvatar.mockClear();
    await renderSettings(createUser('not-an-avatar'));

    expect(mockedCreateAvatar).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ seed: AVATARS_OPTIONS[0].seed }),
    );
  });

  it('cancels logout', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), user: createUser(), isLoggedIn: true },
    });
    const { getByTestId, getByText, queryByText } = await renderWithProviders(<SettingScreen />, { store });

    await fireEvent.press(getByText('logout'));
    expect(getByText('are_you_sure_you_want_to_log_out')).toBeTruthy();
    await fireEvent(getByTestId('logout-modal'), 'requestClose');
    expect(queryByText('are_you_sure_you_want_to_log_out')).toBeNull();

    await fireEvent.press(getByText('logout'));
    await fireEvent.press(getByText('cancel'));

    expect(queryByText('are_you_sure_you_want_to_log_out')).toBeNull();
    expect(store.getState().user.user).not.toBeNull();
    expect(mockedRouter.navigate).not.toHaveBeenCalled();
  });

  it('logs out and navigates to sign-in', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), user: createUser(), isLoggedIn: true },
    });
    const { getAllByText, getByText } = await renderWithProviders(<SettingScreen />, { store });

    await fireEvent.press(getByText('logout'));
    await fireEvent.press(getAllByText('logout')[2]);

    expect(mockedRouter.navigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
    expect(store.getState().user.user).toBeNull();
    expect(store.getState().user.isLoggedIn).toBe(false);
  });
});
