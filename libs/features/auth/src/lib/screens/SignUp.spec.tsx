import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useToast } from 'react-native-toast-notifications';
import { authServices } from '@bookmarkly/data-access';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import SignUpScreen from './SignUp';
import { checkPushNotificationsStatus } from '../providers/push-notification';
import { getSystemLanguage } from '../providers/localization';
import { getSystemAppearance } from '../providers/apparence';
import { createTestStore, renderWithProviders } from '../../../test-utils';

jest.mock('expo-router', () => ({
  router: {
    navigate: jest.fn(),
    back: jest.fn(),
  },
}));

jest.mock('country-list', () => ({
  __esModule: true,
  default: {
    getData: jest.fn(),
  },
}));

jest.mock('country-telephone-data', () => ({
  __esModule: true,
  default: {
    allCountries: [
      { name: 'Poland', dialCode: '48', iso2: 'PL' },
      { name: 'Germany', dialCode: '49', iso2: 'DE' },
      { name: 'United States', dialCode: '1', iso2: 'US' },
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
  const { Pressable, Text } = require('react-native');

  return {
    ...actual,
    BottomSheet: ({
      visible,
      title,
      children,
      onRequestClose,
    }: {
      visible?: boolean;
      title?: string;
      children?: React.ReactNode;
      onRequestClose?: () => void;
    }) =>
      visible
        ? React.createElement(
            React.Fragment,
            null,
            title ? React.createElement(Text, null, title) : null,
            React.createElement(Pressable, { testID: 'sheet-backdrop', onPress: onRequestClose }),
            children,
          )
        : null,
  };
});

jest.mock('../providers/push-notification', () => ({
  checkPushNotificationsStatus: jest.fn(),
}));

jest.mock('../providers/localization', () => ({
  getSystemLanguage: jest.fn(),
}));

jest.mock('../providers/apparence', () => ({
  getSystemAppearance: jest.fn(),
}));

const mockedUseToast = useToast as jest.Mock;
const mockedGetCountries = (jest.requireMock('country-list') as { default: { getData: jest.Mock } }).default.getData;
const mockedCheckPushNotificationsStatus = checkPushNotificationsStatus as jest.Mock;
const mockedGetSystemLanguage = getSystemLanguage as jest.Mock;
const mockedGetSystemAppearance = getSystemAppearance as jest.Mock;
const mockShowToast = jest.fn();

const countries = [
  { code: 'PL', name: 'Poland' },
  { code: 'DE', name: 'Germany' },
  { code: 'US', name: 'United States' },
];

type ScreenQueries = Awaited<ReturnType<typeof renderWithProviders>>;

const fillValidForm = async ({ getByPlaceholderText, getByTestId }: ScreenQueries) => {
  await fireEvent.changeText(getByPlaceholderText('full_name'), 'Jane Doe');
  await fireEvent.changeText(getByPlaceholderText('name@email.com'), 'jane@example.com');
  await fireEvent.changeText(getByPlaceholderText('00 000-000-000'), '123456789');
  await fireEvent.press(getByTestId('terms-checkbox'));
};

const submit = async ({ getAllByText }: ScreenQueries) => {
  const registerButtons = getAllByText('register');
  await fireEvent.press(registerButtons[registerButtons.length - 1]);
};

describe('SignUpScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    mockedGetCountries.mockReturnValue(countries);
    mockedCheckPushNotificationsStatus.mockResolvedValue('granted');
    mockedGetSystemLanguage.mockReturnValue({ languageCode: 'en', regionCode: 'PL' });
    mockedGetSystemAppearance.mockReturnValue('dark');
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('selects the system country from the locale', async () => {
    mockedGetSystemLanguage.mockReturnValue({ languageCode: 'de-DE', regionCode: undefined });
    const { getByText } = await renderWithProviders(<SignUpScreen />);

    await waitFor(() => expect(getByText('Germany')).toBeTruthy());
  });

  it('falls back to Poland when the locale country is unknown', async () => {
    mockedGetSystemLanguage.mockReturnValue({ languageCode: 'fr-FR', regionCode: undefined });
    const { getByText } = await renderWithProviders(<SignUpScreen />);

    await waitFor(() => expect(getByText('Poland')).toBeTruthy());
  });

  it('falls back to Poland when the locale has no region or language', async () => {
    mockedGetSystemLanguage.mockReturnValue({ languageCode: undefined, regionCode: undefined });
    const { getByText } = await renderWithProviders(<SignUpScreen />);

    await waitFor(() => expect(getByText('Poland')).toBeTruthy());
  });

  it('filters countries and applies the selected country', async () => {
    const { getByPlaceholderText, getByText, queryByText } = await renderWithProviders(<SignUpScreen />);

    await fireEvent.press(getByText('Poland'));
    await fireEvent.changeText(getByPlaceholderText('search_your_country'), 'germ');

    expect(getByText('Germany')).toBeTruthy();
    await fireEvent.press(getByText('Germany'));

    expect(queryByText('select_country')).toBeNull();
    expect(getByText('Germany')).toBeTruthy();
  });

  it('cancels country selection without changing the country', async () => {
    const { getByText, queryByText } = await renderWithProviders(<SignUpScreen />);

    await fireEvent.press(getByText('Poland'));
    await fireEvent.press(getByText('cancel'));

    expect(queryByText('select_country')).toBeNull();
    expect(getByText('Poland')).toBeTruthy();
  });

  it('accepts the terms from the terms sheet', async () => {
    const store = createTestStore();
    const { getByText, queryByText } = await renderWithProviders(<SignUpScreen />, { store });

    await fireEvent.press(getByText('terms_and_conditions'));
    await fireEvent.press(getByText('understand'));

    expect(store.getState().user.termsAndConditions).toBe(true);
    expect(queryByText('terms_and_conditions_title')).toBeNull();
  });

  it('closes the terms sheet from the backdrop', async () => {
    const { getByTestId, getByText, queryByText } = await renderWithProviders(<SignUpScreen />);

    await fireEvent.press(getByText('terms_and_conditions'));
    await fireEvent.press(getByTestId('sheet-backdrop'));

    expect(queryByText('terms_and_conditions_title')).toBeNull();
  });

  it('closes the country sheet from the backdrop', async () => {
    const { getByTestId, getByText, queryByText } = await renderWithProviders(<SignUpScreen />);

    await fireEvent.press(getByText('Poland'));
    await fireEvent.press(getByTestId('sheet-backdrop'));

    expect(queryByText('select_country')).toBeNull();
  });

  it('validates required fields before submitting', async () => {
    const queries = await renderWithProviders(<SignUpScreen />);
    const { getByText } = queries;
    const singUpSpy = jest.spyOn(authServices, 'singUp');

    await submit(queries);

    await waitFor(() => {
      expect(getByText('name_min_length')).toBeTruthy();
      expect(getByText('email_required')).toBeTruthy();
      expect(getByText('phone_number_digits')).toBeTruthy();
    });
    expect(singUpSpy).not.toHaveBeenCalled();
  });

  it('submits the registration, stores the phone, and navigates to verification', async () => {
    mockedGetSystemLanguage.mockReturnValue({ languageCode: undefined, regionCode: 'PL' });
    const store = createTestStore();
    const singUpSpy = jest.spyOn(authServices, 'singUp').mockResolvedValue({ message: 'ok' });
    const queries = await renderWithProviders(<SignUpScreen />, { store });
    const { getByPlaceholderText } = queries;

    await fillValidForm(queries);
    await submit(queries);

    await waitFor(() => expect(singUpSpy).toHaveBeenCalledTimes(1));
    expect(singUpSpy).toHaveBeenCalledWith({
      user: expect.objectContaining({
        name: 'Jane Doe',
        email: 'jane@example.com',
        phone: '+48123456789',
        terms: true,
        settings: {
          notification: 'granted',
          language: 'en',
          appearance: 'dark',
          fontSize: 16,
          avatar: 'Ryker',
        },
      }),
    });
    expect(store.getState().user.phone).toBe('+48123456789');
    expect(router.navigate).toHaveBeenCalledWith(APP_ROUTES.VERIFY_CODE);
    expect(mockShowToast).toHaveBeenCalledWith('[Success] : You will get verification code', { type: 'success' });
    expect(getByPlaceholderText('full_name').props['value']).toBe('');
  });

  it('shows an error toast when registration fails', async () => {
    const singUpSpy = jest.spyOn(authServices, 'singUp').mockRejectedValue(new Error('network'));
    const queries = await renderWithProviders(<SignUpScreen />);

    await fillValidForm(queries);
    await submit(queries);

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('[Error] : Wrong phone number', { type: 'error' });
    });
    expect(singUpSpy).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('[onSubmit]:', expect.any(Error));
  });

  it('navigates back from the header', async () => {
    const { getAllByTestId } = await renderWithProviders(<SignUpScreen />);

    await fireEvent.press(getAllByTestId('vector-icon')[0]);

    expect(router.back).toHaveBeenCalled();
  });
});
