import { axiosInstance, API_URLS } from './utils';
import authServices from './auth.services';
import type { TSignUpPayload } from '@bookmarkly/shared/types';

jest.mock('./utils', () => ({
  API_URLS: {
    AUTH_SING_IN_URL: '/sign-in',
    AUTH_SING_UP_URL: '/sign-up',
    AUTH_VERIFY_CODE_URL: '/verify-code',
    AUTH_VERIFY_SESSION: '/verify-session',
  },
  axiosInstance: {
    post: jest.fn(),
    get: jest.fn(),
  },
}));

const mockedPost = axiosInstance.post as jest.Mock;
const mockedGet = axiosInstance.get as jest.Mock;

const signUpPayload = {
  user: {
    phone: '+10000000000',
    email: 'user@example.com',
    name: 'User',
    settings: {
      avatar: '',
      fontSize: 16,
      notification: 'granted',
      appearance: 'light',
      language: 'en',
    },
  },
} as unknown as TSignUpPayload;

describe('authServices', () => {
  beforeEach(() => jest.clearAllMocks());

  it('signs in with the phone payload', async () => {
    mockedPost.mockResolvedValue({ data: { message: 'ok' } });

    await expect(authServices.singIn({ phone: '+10000000000' })).resolves.toEqual({ message: 'ok' });
    expect(mockedPost).toHaveBeenCalledWith(API_URLS.AUTH_SING_IN_URL, { phone: '+10000000000' });
  });

  it('signs up with the user wrapped in a body field', async () => {
    mockedPost.mockResolvedValue({ data: { message: 'ok' } });

    await expect(authServices.singUp(signUpPayload)).resolves.toEqual({ message: 'ok' });
    expect(mockedPost).toHaveBeenCalledWith(API_URLS.AUTH_SING_UP_URL, { body: signUpPayload });
  });

  it('does not mutate the sign-up payload', async () => {
    mockedPost.mockResolvedValue({ data: { message: 'ok' } });
    const original = JSON.parse(JSON.stringify(signUpPayload));

    await authServices.singUp(signUpPayload);

    expect(signUpPayload).toEqual(original);
  });

  it('verifies a code', async () => {
    mockedPost.mockResolvedValue({ data: { message: 'ok', user: {}, token: 'token' } });

    await expect(authServices.verifyCode({ phone: '+10000000000', otp: '123456' })).resolves.toEqual({
      message: 'ok',
      user: {},
      token: 'token',
    });
    expect(mockedPost).toHaveBeenCalledWith(API_URLS.AUTH_VERIFY_CODE_URL, {
      phone: '+10000000000',
      otp: '123456',
    });
  });

  it('verifies the session', async () => {
    mockedGet.mockResolvedValue({ data: { valid: true, user: null } });

    await expect(authServices.verifySession()).resolves.toEqual({ valid: true, user: null });
    expect(mockedGet).toHaveBeenCalledWith(API_URLS.AUTH_VERIFY_SESSION);
  });

  it('wraps request errors with the method name', async () => {
    mockedPost.mockRejectedValue(new Error('network'));

    await expect(authServices.singIn({ phone: '+10000000000' })).rejects.toThrow('[singIn]');
  });

  it('wraps sign-up errors', async () => {
    mockedPost.mockRejectedValue(new Error('network'));

    await expect(authServices.singUp(signUpPayload)).rejects.toThrow('[singUp]');
  });

  it('wraps verification-code errors', async () => {
    mockedPost.mockRejectedValue(new Error('network'));

    await expect(authServices.verifyCode({ phone: '+10000000000', otp: '123456' })).rejects.toThrow('[verifyCode]');
  });

  it('wraps session-verification errors', async () => {
    mockedGet.mockRejectedValue(new Error('network'));

    await expect(authServices.verifySession()).rejects.toThrow('[verifySession]');
  });
});
