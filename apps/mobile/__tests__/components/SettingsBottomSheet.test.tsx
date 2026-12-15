import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import * as Localization from 'expo-localization';
import { reduxStorage } from '@bookmarkly/data-access';
import { AVATARS_OPTIONS } from '@bookmarkly/shared/utils';
import { Appearance, Avatars, Language, Notification, Storage } from '@/components/bottom-sheet/SettingsBottomSheet';
import SettingsFooter from '@/components/SettingFooter';
import { renderWithProviders } from '../test-utils';

const mockGetSelectedSettings = jest.fn();
const mockUpdateSettings = jest.fn();
const mockChangeLanguage = jest.fn();
const mockSetColorScheme = jest.fn();

jest.mock('@/hooks/useUpdateSettings', () => ({
  useUpdateSettings: () => ({
    getSelectedSettings: mockGetSelectedSettings,
    updateSettings: mockUpdateSettings,
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { changeLanguage: mockChangeLanguage },
  }),
}));

jest.mock('nativewind/dist/stylesheet', () => ({
  useColorScheme: () => ({ setColorScheme: mockSetColorScheme }),
}));

jest.mock('react-native-country-flag', () => () => null);

describe('SettingsBottomSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSelectedSettings.mockReturnValue(undefined);
    mockUpdateSettings.mockResolvedValue(undefined);
    mockChangeLanguage.mockResolvedValue(undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(reduxStorage, 'getTotalSize').mockResolvedValue(2 * 1024 * 1024);
    jest.spyOn(reduxStorage, 'clearStorage').mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('toggles notification permission and closes', async () => {
    const handleClose = jest.fn();
    const { getByRole, getByText } = await renderWithProviders(<Notification handleClose={handleClose} />);

    const permissionSwitch = getByRole('switch');
    expect(permissionSwitch.props.value).toBe(false);
    await fireEvent(permissionSwitch, 'valueChange', true);
    expect(permissionSwitch.props.value).toBe(true);

    await fireEvent.press(getByText('close'));
    expect(handleClose).toHaveBeenCalled();
  });

  it('applies appearance changes within the font-size bounds', async () => {
    mockGetSelectedSettings.mockImplementation((key: string) => {
      if (key === 'appearance') return 'dark';
      if (key === 'fontSize') return 12;
      return undefined;
    });
    const handleClose = jest.fn();
    const { getByTestId, getByText } = await renderWithProviders(<Appearance handleClose={handleClose} />);

    expect(getByTestId('font-minus').props.accessibilityState.disabled).toBe(true);

    await fireEvent.press(getByTestId('font-plus'));
    await fireEvent.press(getByTestId('theme-light'));
    await fireEvent.press(getByText('apply'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ appearance: 'light', fontSize: 13 });
    expect(mockSetColorScheme).toHaveBeenCalledWith('light');
    expect(handleClose).toHaveBeenCalled();
  });

  it('disables the font increase at the upper bound and uses appearance defaults', async () => {
    mockGetSelectedSettings.mockImplementation((key: string) => (key === 'fontSize' ? 18 : undefined));
    const handleClose = jest.fn();
    const { getByTestId, getByText } = await renderWithProviders(<Appearance handleClose={handleClose} />);

    expect(getByTestId('font-plus').props.accessibilityState.disabled).toBe(true);

    await fireEvent.press(getByTestId('font-minus'));
    await fireEvent.press(getByText('apply'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ appearance: 'light', fontSize: 17 });
    expect(handleClose).toHaveBeenCalled();
  });

  it('uses appearance defaults and selects the dark theme', async () => {
    const handleClose = jest.fn();
    const { getByTestId, getByText } = await renderWithProviders(<Appearance handleClose={handleClose} />);

    await fireEvent.press(getByTestId('theme-dark'));
    await fireEvent.press(getByText('apply'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ appearance: 'dark', fontSize: 14 });
    expect(handleClose).toHaveBeenCalled();
  });

  it('selects and applies a language', async () => {
    mockGetSelectedSettings.mockReturnValue('de');
    const handleClose = jest.fn();
    const { getByText } = await renderWithProviders(<Language handleClose={handleClose} />);

    await fireEvent.press(getByText('Polish'));
    await fireEvent.press(getByText('apply'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ language: 'pl' });
    expect(mockChangeLanguage).toHaveBeenCalledWith('pl');
    expect(handleClose).toHaveBeenCalled();
  });

  it('closes the language sheet when changing language fails', async () => {
    mockChangeLanguage.mockRejectedValue(new Error('language failed'));
    const handleClose = jest.fn();
    const { getByText } = await renderWithProviders(<Language handleClose={handleClose} />);

    await fireEvent.press(getByText('German'));
    await fireEvent.press(getByText('apply'));

    await waitFor(() => expect(handleClose).toHaveBeenCalled());
    expect(console.error).toHaveBeenCalled();
  });

  it('does nothing when no language is selected', async () => {
    jest.spyOn(Localization, 'getLocales').mockReturnValue([{ languageCode: null } as never]);
    const handleClose = jest.fn();
    const { getByText } = await renderWithProviders(<Language handleClose={handleClose} />);

    await fireEvent.press(getByText('apply'));

    expect(mockUpdateSettings).not.toHaveBeenCalled();
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('shows storage size and clears local storage after confirmation', async () => {
    const { getByTestId, getByText, queryByText } = await renderWithProviders(<Storage handleClose={jest.fn()} />);

    await waitFor(() => expect(getByText(/2\.00/)).toBeTruthy());

    await fireEvent.press(getByTestId('clear-storage'));
    expect(getByText('clear_local_storage')).toBeTruthy();
    await fireEvent.press(getByText('cancel'));
    expect(queryByText('clear_local_storage')).toBeNull();

    await fireEvent.press(getByTestId('clear-storage'));
    await fireEvent(getByTestId('storage-modal'), 'requestClose');
    expect(queryByText('clear_local_storage')).toBeNull();

    await fireEvent.press(getByTestId('clear-storage'));
    await fireEvent.press(getByText('clear'));
    expect(reduxStorage.clearStorage).toHaveBeenCalled();
  });

  it('does not update storage after unmount', async () => {
    let resolveSize: (size: number) => void = () => undefined;
    jest.spyOn(reduxStorage, 'getTotalSize').mockReturnValue(
      new Promise<number>((resolve) => {
        resolveSize = resolve;
      }),
    );

    const { unmount } = await renderWithProviders(<Storage handleClose={jest.fn()} />);
    unmount();
    resolveSize(1024 * 1024);
    await new Promise((resolve) => setImmediate(resolve));
  });

  it('applies a selected avatar', async () => {
    const handleClose = jest.fn();
    const updateAvatar = jest.fn();
    const { getByTestId, getByText } = await renderWithProviders(
      <Avatars avatar={null} updateAvatar={updateAvatar} handleClose={handleClose} />,
    );

    await fireEvent.press(getByTestId(`avatar-${AVATARS_OPTIONS[1].seed}`));
    await fireEvent.press(getByText('apply'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ avatar: AVATARS_OPTIONS[1].seed });
    expect(updateAvatar).toHaveBeenCalledWith(AVATARS_OPTIONS[1]);
    expect(handleClose).toHaveBeenCalled();
  });

  it('closes the avatar sheet when saving fails', async () => {
    mockUpdateSettings.mockRejectedValue(new Error('avatar failed'));
    const handleClose = jest.fn();
    const updateAvatar = jest.fn();
    const { getByTestId, getByText } = await renderWithProviders(
      <Avatars avatar={null} updateAvatar={updateAvatar} handleClose={handleClose} />,
    );

    await fireEvent.press(getByTestId(`avatar-${AVATARS_OPTIONS[1].seed}`));
    await fireEvent.press(getByText('apply'));

    await waitFor(() => expect(handleClose).toHaveBeenCalled());
    expect(console.error).toHaveBeenCalled();
    expect(updateAvatar).not.toHaveBeenCalled();
  });

  it('renders the apply or close footer action', async () => {
    const onApply = jest.fn();
    const onClose = jest.fn();
    const { getByText, rerender } = await renderWithProviders(
      <SettingsFooter hasChanged onApply={onApply} onClose={onClose} />,
    );

    await fireEvent.press(getByText('apply'));
    expect(onApply).toHaveBeenCalled();

    await rerender(<SettingsFooter hasChanged={false} onApply={onApply} onClose={onClose} />);
    await fireEvent.press(getByText('close'));
    expect(onClose).toHaveBeenCalled();
  });
});
