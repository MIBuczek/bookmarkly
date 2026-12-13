import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { useToast } from 'react-native-toast-notifications';
import { authServices } from '@bookmarkly/data-access';
import { SignInScreen } from '@bookmarkly/features/auth';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import { createTestStore, renderWithStore } from '../test-utils';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@bookmarkly/ui', () => {
  const actual = jest.requireActual('@bookmarkly/ui');
  return {
    ...actual,
    BottomSheet: ({ visible, children }: { visible?: boolean; children?: React.ReactNode }) =>
      visible ? children : null,
  };
});

const mockedUseRouter = useRouter as jest.Mock;
const mockedUseToast = useToast as jest.Mock;
const mockNavigate = jest.fn();
const mockShowToast = jest.fn();

describe('SignInScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({ navigate: mockNavigate });
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('requires a phone number', async () => {
    const singInSpy = jest.spyOn(authServices, 'singIn');
    const { getByText } = await renderWithStore(<SignInScreen />, { store: createTestStore() });

    await fireEvent.press(getByText('login'));

    await waitFor(() => {
      expect(getByText('phone_number_required')).toBeTruthy();
    });
    expect(singInSpy).not.toHaveBeenCalled();
  });

  it('signs in and navigates to verification', async () => {
    const store = createTestStore();
    const singInSpy = jest.spyOn(authServices, 'singIn').mockResolvedValue({ message: 'ok' });
    const { getByPlaceholderText, getByText } = await renderWithStore(<SignInScreen />, { store });

    await fireEvent.changeText(getByPlaceholderText('phone_number'), '5551234567');
    await fireEvent.press(getByText('login'));

    await waitFor(() => {
      expect(singInSpy).toHaveBeenCalledWith({ phone: '+15551234567' });
    });
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.VERIFY_CODE);
    expect(store.getState().user.phone).toBe('+15551234567');
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : You will get verification code', { type: 'success' });
  });
});
