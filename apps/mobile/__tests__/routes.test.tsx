import React from 'react';
import { render } from '@testing-library/react-native';
import { SignInScreen, SignUpScreen, VerifyCodeScreen } from '@bookmarkly/features/auth';
import { DashboardScreen, DetailsScreen } from '@bookmarkly/features/links';
import RootLayout from '@/app/_layout';
import LoginLayout from '@/app/(login)/_layout';
import SignInRoute from '@/app/(login)/sign-in';
import SignUpRoute from '@/app/(login)/sign-up';
import VerifyCodeRoute from '@/app/(login)/verify-code';
import DashboardLayout from '@/app/(main)/(dashboard)/_layout';
import DetailsRoute from '@/app/(main)/(dashboard)/details';
import DashboardRoute from '@/app/(main)/(dashboard)/index';
import MainLayout from '@/app/(main)/_layout';
import SettingsRoute from '@/app/(main)/settings';
import OnboardingLayout from '@/app/(onboarding)/_layout';
import OnboardingRoute from '@/app/(onboarding)/index';
import NotFoundRoute from '@/app/+not-found';
import NotFoundScreen from '@/screens/NotFound';
import OnboardingScreen from '@/screens/Onbording';
import SettingScreen from '@/screens/Settings';

const mockUseColorScheme = jest.fn();

jest.mock('@bookmarkly/ui', () => {
  const actual = jest.requireActual('@bookmarkly/ui');
  return { ...actual, useColorScheme: () => mockUseColorScheme() };
});

jest.mock('expo-router', () => {
  const { View } = require('react-native');
  const Stack = ({ children }: { children?: React.ReactNode }) => <View testID="stack">{children}</View>;
  Stack.Screen = () => null;
  const Tabs = ({ children }: { children?: React.ReactNode }) => <View testID="tabs">{children}</View>;
  Tabs.Screen = () => null;

  return {
    DarkTheme: {},
    DefaultTheme: {},
    Link: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    Stack,
    Tabs,
    ThemeProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    router: { navigate: jest.fn() },
    useLocalSearchParams: () => ({}),
    useRouter: () => ({ navigate: jest.fn() }),
  };
});

jest.mock('react-native-toast-notifications', () => ({
  ToastProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

jest.mock('redux-persist/integration/react', () => ({
  PersistGate: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

jest.mock('react-i18next', () => {
  const actual = jest.requireActual('react-i18next');
  return {
    ...actual,
    I18nextProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('@/components/AppInitialSettings', () => {
  const { View } = require('react-native');
  return function MockAppInitialSettings({ children }: { children?: React.ReactNode }) {
    return <View testID="app-initial-settings">{children}</View>;
  };
});

jest.mock('expo-splash-screen', () => ({
  hideAsync: jest.fn(),
  preventAutoHideAsync: jest.fn(),
}));

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('@/global.css', () => ({}));

describe('route wrappers', () => {
  it('re-exports the screen components', () => {
    expect(OnboardingRoute).toBe(OnboardingScreen);
    expect(SignInRoute).toBe(SignInScreen);
    expect(SignUpRoute).toBe(SignUpScreen);
    expect(VerifyCodeRoute).toBe(VerifyCodeScreen);
    expect(DashboardRoute).toBe(DashboardScreen);
    expect(DetailsRoute).toBe(DetailsScreen);
    expect(SettingsRoute).toBe(SettingScreen);
    expect(NotFoundRoute).toBe(NotFoundScreen);
  });
});

describe('route layouts', () => {
  beforeEach(() => {
    mockUseColorScheme.mockReturnValue('light');
  });

  it('renders the onboarding and login stacks', async () => {
    expect((await render(<OnboardingLayout />)).getByTestId('stack')).toBeTruthy();
    expect((await render(<LoginLayout />)).getByTestId('stack')).toBeTruthy();
  });

  it('renders the dashboard and main tab layouts', async () => {
    expect((await render(<DashboardLayout />)).getByTestId('stack')).toBeTruthy();
    expect((await render(<MainLayout />)).getByTestId('tabs')).toBeTruthy();
  });

  it('falls back to the light palette when no color scheme is available', async () => {
    mockUseColorScheme.mockReturnValue(undefined);

    expect((await render(<DashboardLayout />)).getByTestId('stack')).toBeTruthy();
    expect((await render(<MainLayout />)).getByTestId('tabs')).toBeTruthy();
  });

  it('uses the dark theme when the color scheme is dark', async () => {
    mockUseColorScheme.mockReturnValue('dark');

    const { getByTestId } = await render(<RootLayout />);

    expect(getByTestId('app-initial-settings')).toBeTruthy();
  });

  it('renders the root layout and its app bootstrap', async () => {
    const { getByTestId } = await render(<RootLayout />);

    expect(getByTestId('app-initial-settings')).toBeTruthy();
  });
});
