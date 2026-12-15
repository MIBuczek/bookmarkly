import React from 'react';
import { Text } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { useColorScheme } from '@bookmarkly/ui';
import { useColorScheme as useNativeWindColorScheme } from 'nativewind/dist/stylesheet';
import * as SplashScreen from 'expo-splash-screen';
import { router } from 'expo-router';
import { useFonts } from 'expo-font';
import { userSlice } from '@bookmarkly/data-access';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import AppInitialSettings from '@/components/AppInitialSettings';
import { makeUser } from '../fixtures';
import { createTestStore, renderWithProviders } from '../test-utils';

const mockCheckToken = jest.fn();
const mockChangeLanguage = jest.fn();
const mockSetColorScheme = jest.fn();
const mockUseFonts = jest.fn();

jest.mock('@bookmarkly/features/auth', () => ({
  useAuthGuard: () => ({ checkToken: mockCheckToken }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { changeLanguage: mockChangeLanguage } }),
}));

jest.mock('@bookmarkly/ui', () => ({
  useColorScheme: jest.fn(),
}));

jest.mock('nativewind/dist/stylesheet', () => ({
  useColorScheme: () => ({ setColorScheme: mockSetColorScheme }),
}));

jest.mock('expo-splash-screen', () => ({
  hideAsync: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
}));

jest.mock('expo-font', () => ({
  useFonts: () => mockUseFonts(),
}));

const mockedUseColorScheme = useColorScheme as jest.Mock;
const mockedRouter = router as unknown as { navigate: jest.Mock };
const mockedSplashScreen = SplashScreen as unknown as { hideAsync: jest.Mock };

const renderSettings = (user: ReturnType<typeof makeUser> | null = null, onboarded = false) =>
  renderWithProviders(
    <AppInitialSettings>
      <Text>app content</Text>
    </AppInitialSettings>,
    { store: createTestStore({ user: { ...userSlice.getInitialState(), user, onboarded } }) },
  );

describe('AppInitialSettings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseFonts.mockReturnValue([true]);
    mockedUseColorScheme.mockReturnValue('light');
    mockCheckToken.mockResolvedValue(undefined);
    mockChangeLanguage.mockResolvedValue(undefined);
  });

  it('redirects to onboarding and initializes language and color defaults', async () => {
    const { getByText } = await renderSettings();

    await waitFor(() => expect(mockedRouter.navigate).toHaveBeenCalledWith(APP_ROUTES.ONBOARDING));
    expect(getByText('app content')).toBeTruthy();
    expect(mockedSplashScreen.hideAsync).toHaveBeenCalled();
    expect(mockCheckToken).not.toHaveBeenCalled();
    expect(mockChangeLanguage).toHaveBeenCalledWith('en');
    expect(mockSetColorScheme).toHaveBeenCalledWith('light');
  });

  it('checks the token and initializes user language and appearance', async () => {
    const user = makeUser({ settings: { ...makeUser().settings, language: 'de', appearance: 'dark' } });
    await renderSettings(user, true);

    await waitFor(() => expect(mockCheckToken).toHaveBeenCalled());
    expect(mockChangeLanguage).toHaveBeenCalledWith('de');
    expect(mockSetColorScheme).toHaveBeenCalledWith('dark');
    expect(mockedRouter.navigate).not.toHaveBeenCalled();
  });

  it('uses the system dark scheme when the user has no appearance setting', async () => {
    mockedUseColorScheme.mockReturnValue('dark');
    await renderSettings(makeUser({ settings: { ...makeUser().settings, appearance: undefined as never } }), true);

    await waitFor(() => expect(mockSetColorScheme).toHaveBeenCalledWith('dark'));
  });

  it('uses the system light scheme when the user has no appearance setting', async () => {
    await renderSettings(makeUser({ settings: { ...makeUser().settings, appearance: undefined as never } }), true);

    await waitFor(() => expect(mockSetColorScheme).toHaveBeenCalledWith('light'));
  });
});
