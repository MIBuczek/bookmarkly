import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { useToast } from 'react-native-toast-notifications';
import { authServices, storeActions } from '@bookmarkly/data-access';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import SignInScreen from './SignIn';
import { getSystemLanguage } from '../providers/localization';
import { createTestStore, renderWithProviders } from '../../../test-utils';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

jest.mock('country-telephone-data', () => ({
  __esModule: true,
  default: {
    allCountries: [
      { name: 'United States', dialCode: '1', iso2: 'us' },
      { name: 'Germany', dialCode: '49', iso2: 'de' },
      { name: 'Poland', dialCode: '48', iso2: 'pl' },
    ],
  },
}));

jest.mock('lodash-es', () => ({
  debounce: (fn: (...args: never[]) => void) => {
    const debounced = (...args: never[]) => fn(...args);
    debounced.cancel = jest.fn();
    return debounced;
  },
}));

jest.mock('@bookmarkly/ui', () => {
  const actual = jest.requireActual('@bookmarkly/ui');
  const React = require('react');

  return {
    ...actual,
    BottomSheet: ({ visible, children }: { visible?: boolean; children?: React.ReactNode }) =>
      visible ? React.createElement(React.Fragment, null, children) : null,
  };
});

jest.mock('../providers/localization', () => ({
  getSystemLanguage: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;
const mockedUseToast = useToast as jest.Mock;
const mockedGetSystemLanguage = getSystemLanguage as jest.Mock;
const mockNavigate = jest.fn();
const mockShowToast = jest.fn();

const fillPhone = async (queries: Awaited<ReturnType<typeof renderWithProviders>>) => {
  await fireEvent.changeText(queries.getByPlaceholderText('phone_number'), '5551234567');
};

describe('SignInScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({ navigate: mockNavigate });
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    mockedGetSystemLanguage.mockReturnValue({ languageCode: 'en', regionCode: 'US' });
    (jest.requireMock('country-telephone-data') as { default: { allCountries: unknown[] } }).default.allCountries = [
      { name: 'United States', dialCode: '1', iso2: 'us' },
      { name: 'Germany', dialCode: '49', iso2: 'de' },
      { name: 'Poland', dialCode: '48', iso2: 'pl' },
    ];
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('validates the phone number before signing in', async () => {
    const singInSpy = jest.spyOn(authServices, 'singIn');
    const queries = await renderWithProviders(<SignInScreen />);

    await fireEvent.press(queries.getByText('login'));

    await waitFor(() => expect(queries.getByText('phone_number_required')).toBeTruthy());
    expect(singInSpy).not.toHaveBeenCalled();
  });

  it('signs in with the system phone code and navigates to verification', async () => {
    const store = createTestStore();
    const singInSpy = jest.spyOn(authServices, 'singIn').mockResolvedValue({ message: 'ok' });
    const queries = await renderWithProviders(<SignInScreen />, { store });

    await waitFor(() => expect(queries.getByText('+1')).toBeTruthy());
    await fillPhone(queries);
    await fireEvent.press(queries.getByText('login'));

    await waitFor(() => expect(singInSpy).toHaveBeenCalledWith({ phone: '+15551234567' }));
    expect(store.getState().user.phone).toBe('+15551234567');
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.VERIFY_CODE);
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : You will get verification code', { type: 'success' });
    expect(queries.getByPlaceholderText('phone_number').props['value']).toBe('');
  });

  it('uses the stored phone code when one is already selected', async () => {
    const store = createTestStore();
    store.dispatch(
      storeActions.user.setPhoneCode({
        phoneCode: { name: 'Poland', dialCode: '48', iso2: 'pl' } as never,
      }),
    );
    const singInSpy = jest.spyOn(authServices, 'singIn').mockResolvedValue({ message: 'ok' });
    const queries = await renderWithProviders(<SignInScreen />, { store });

    expect(queries.getByText('+48')).toBeTruthy();
    await fillPhone(queries);
    await fireEvent.press(queries.getByText('login'));

    await waitFor(() => expect(singInSpy).toHaveBeenCalledWith({ phone: '+485551234567' }));
  });

  it('shows an error toast when sign-in fails', async () => {
    jest.spyOn(authServices, 'singIn').mockRejectedValue(new Error('network'));
    const queries = await renderWithProviders(<SignInScreen />);

    await fillPhone(queries);
    await fireEvent.press(queries.getByText('login'));

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('[Error] : Wrong phone number', { type: 'error' });
    });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('[onSubmit]:', expect.any(Error));
  });

  it('requires a selected country before signing in', async () => {
    const countryData = (jest.requireMock('country-telephone-data') as { default: { allCountries: unknown[] } })
      .default;
    countryData.allCountries = [];
    mockedGetSystemLanguage.mockReturnValue({ languageCode: 'en', regionCode: undefined });
    const singInSpy = jest.spyOn(authServices, 'singIn');
    const queries = await renderWithProviders(<SignInScreen />);

    await fillPhone(queries);
    await fireEvent.press(queries.getByText('login'));

    expect(mockShowToast).toHaveBeenCalledWith('[Error] : Please select country', { type: 'error' });
    expect(singInSpy).not.toHaveBeenCalled();
  });

  it('filters and selects a phone code from the country sheet', async () => {
    const store = createTestStore();
    const queries = await renderWithProviders(<SignInScreen />, { store });

    await waitFor(() => expect(queries.getByText('+1')).toBeTruthy());
    await fireEvent.press(queries.getByText('+1'));
    await fireEvent.changeText(queries.getByPlaceholderText('search'), 'germ');

    expect(queries.getByText('(49) Germany')).toBeTruthy();
    await fireEvent.press(queries.getByText('(49) Germany'));

    expect(store.getState().user.phoneCode?.iso2).toBe('de');
    expect(queries.getByText('+49')).toBeTruthy();
  });

  it('cancels phone-code selection', async () => {
    const queries = await renderWithProviders(<SignInScreen />);

    await waitFor(() => expect(queries.getByText('+1')).toBeTruthy());
    await fireEvent.press(queries.getByText('+1'));
    await fireEvent.press(queries.getByText('cancel'));

    expect(queries.queryByPlaceholderText('search')).toBeNull();
  });

  it('navigates to the registration screen', async () => {
    const queries = await renderWithProviders(<SignInScreen />);

    await fireEvent.press(queries.getByText('register'));

    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.SIGN_UP);
  });
});
