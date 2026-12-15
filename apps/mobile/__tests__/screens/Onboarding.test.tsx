import React from 'react';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { userSlice } from '@bookmarkly/data-access';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import OnboardingScreen from '@/screens/Onbording';
import { createTestStore, renderWithProviders } from '../test-utils';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

jest.mock('react-native-elements/dist/helpers', () => ({ ScreenHeight: 800 }));

const mockedUseRouter = useRouter as jest.Mock;
const mockNavigate = jest.fn();

describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({ navigate: mockNavigate });
  });

  it('selects a slide with a dot', async () => {
    const { getByTestId, getByText } = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(getByTestId('slide-dot-3'));

    expect(getByText('close')).toBeTruthy();
  });

  it('redirects already-onboarded users', async () => {
    const store = createTestStore({ user: { ...userSlice.getInitialState(), onboarded: true } });
    await renderWithProviders(<OnboardingScreen />, { store });

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN));
  });
  it('moves through the slides and completes onboarding', async () => {
    jest.useFakeTimers();
    const store = createTestStore();
    const { getByText } = await renderWithProviders(<OnboardingScreen />, { store });

    expect(getByText('next')).toBeTruthy();
    await fireEvent.press(getByText('next'));
    expect(getByText('next')).toBeTruthy();
    await fireEvent.press(getByText('next'));
    expect(getByText('close')).toBeTruthy();

    await fireEvent.press(getByText('close'));

    expect(store.getState().user.onboarded).toBe(true);
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_IN);
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });
});
