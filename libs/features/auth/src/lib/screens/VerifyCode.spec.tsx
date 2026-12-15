import React from 'react';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { authServices, storeActions } from '@bookmarkly/data-access';
import { APP_ROUTES } from '@bookmarkly/shared/utils';
import VerifyCodeScreen from './VerifyCode';
import { createTestStore, makeUser, renderWithProviders } from '../../../test-utils';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

const mockedUseRouter = useRouter as jest.Mock;
const mockNavigate = jest.fn();
const mockBack = jest.fn();
const phone = '+48123456789';

const createStoreWithPhone = () => {
  const store = createTestStore();
  store.dispatch(storeActions.user.setPhone({ phone }));
  return store;
};

describe('VerifyCodeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({ navigate: mockNavigate, back: mockBack });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('does not verify an empty or incomplete code', async () => {
    const store = createStoreWithPhone();
    const verifyCodeSpy = jest.spyOn(authServices, 'verifyCode');
    const { getByTestId, getByText } = await renderWithProviders(<VerifyCodeScreen />, { store });

    await fireEvent.press(getByText('continue'));
    await fireEvent.changeText(getByTestId('code-field'), '123');
    await fireEvent.press(getByText('continue'));

    expect(verifyCodeSpy).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('verifies a complete code, stores the session, and navigates to the dashboard', async () => {
    const store = createStoreWithPhone();
    const user = makeUser();
    const verifyCodeSpy = jest
      .spyOn(authServices, 'verifyCode')
      .mockResolvedValue({ message: 'ok', user, token: 'token-1' });
    const { getByTestId, getByText } = await renderWithProviders(<VerifyCodeScreen />, { store });

    await fireEvent.changeText(getByTestId('code-field'), '123456');
    await fireEvent.press(getByText('continue'));

    await waitFor(() => expect(verifyCodeSpy).toHaveBeenCalledWith({ phone, otp: '123456' }));
    expect(store.getState().user.user).toEqual(user);
    expect(store.getState().user.token).toBe('token-1');
    expect(mockNavigate).toHaveBeenCalledWith(APP_ROUTES.DASHBOARD);
    expect(getByTestId('code-field').props['value']).toBe('');
  });

  it('handles verification errors without navigating and clears the code', async () => {
    const store = createStoreWithPhone();
    jest.spyOn(authServices, 'verifyCode').mockRejectedValue(new Error('invalid code'));
    const { getByTestId, getByText } = await renderWithProviders(<VerifyCodeScreen />, { store });

    await fireEvent.changeText(getByTestId('code-field'), '123456');
    await fireEvent.press(getByText('continue'));

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(getByTestId('code-field').props['value']).toBe('');
  });

  it('does not resend without a phone number', async () => {
    jest.useFakeTimers();
    const singInSpy = jest.spyOn(authServices, 'singIn');
    const { getByText } = await renderWithProviders(<VerifyCodeScreen />);

    await act(async () => {
      jest.advanceTimersByTime(90000);
    });
    await fireEvent.press(getByText('resend_code'));

    expect(singInSpy).not.toHaveBeenCalled();
  });

  it('counts down and resets the countdown after a successful resend', async () => {
    jest.useFakeTimers();
    const store = createStoreWithPhone();
    const singInSpy = jest.spyOn(authServices, 'singIn').mockResolvedValue({ message: 'ok' });
    const { getByText } = await renderWithProviders(<VerifyCodeScreen />, { store });

    expect(getByText("resend_code (90's)")).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(90000);
    });

    expect(getByText('resend_code')).toBeTruthy();
    await fireEvent.press(getByText('resend_code'));

    await waitFor(() => expect(singInSpy).toHaveBeenCalledWith({ phone }));
    expect(getByText("resend_code (90's)")).toBeTruthy();
  });

  it('handles resend errors without resetting the countdown', async () => {
    jest.useFakeTimers();
    const store = createStoreWithPhone();
    jest.spyOn(authServices, 'singIn').mockRejectedValue(new Error('network'));
    const { getByText } = await renderWithProviders(<VerifyCodeScreen />, { store });

    await act(async () => {
      jest.advanceTimersByTime(90000);
    });
    await fireEvent.press(getByText('resend_code'));

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(getByText('resend_code')).toBeTruthy();
  });

  it('navigates back from the header', async () => {
    const { getAllByTestId } = await renderWithProviders(<VerifyCodeScreen />, { store: createStoreWithPhone() });

    await fireEvent.press(getAllByTestId('vector-icon')[0]);

    expect(mockBack).toHaveBeenCalled();
  });
});
