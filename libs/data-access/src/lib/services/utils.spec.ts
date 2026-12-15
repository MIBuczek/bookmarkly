import type { InternalAxiosRequestConfig } from 'axios';
import { store } from '../store';
import { API_URLS, axiosInstance } from './utils';

jest.mock('../store', () => ({
  store: {
    getState: jest.fn(),
  },
}));

const mockedGetState = store.getState as jest.Mock;

const makeAdapter = () =>
  jest.fn(async (config: InternalAxiosRequestConfig) => ({
    data: { ok: true },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  }));

describe('axiosInstance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetState.mockReturnValue({ user: { token: null } });
  });

  it('uses the configured API base URL and timeout', () => {
    const baseUrl = process.env['EXPO_PUBLIC_API_URL'] || 'http://localhost:3000/api';

    expect(axiosInstance.defaults.baseURL).toBe(baseUrl);
    expect(axiosInstance.defaults.timeout).toBe(10000);
    expect(API_URLS.AUTH_SING_IN_URL).toBe(`${baseUrl}/sign-in`);
    expect(API_URLS.LINKS_URL).toBe(`${baseUrl}/links`);
  });

  it('adds a bearer token when the store has one', async () => {
    mockedGetState.mockReturnValue({ user: { token: 'token-1' } });
    const adapter = makeAdapter();

    await axiosInstance.get('/protected', { adapter });

    const config = adapter.mock.calls[0][0] as InternalAxiosRequestConfig;
    expect(config.headers.Authorization).toBe('Bearer token-1');
  });

  it('leaves the authorization header absent without a token', async () => {
    const adapter = makeAdapter();

    await axiosInstance.get('/public', { adapter });

    const config = adapter.mock.calls[0][0] as InternalAxiosRequestConfig;
    expect(config.headers.Authorization).toBeUndefined();
  });

  it('rejects when the request interceptor rejects', async () => {
    const handler = (
      axiosInstance.interceptors.request as unknown as {
        handlers: { rejected: (error: unknown) => Promise<unknown> }[];
      }
    ).handlers[0];

    await expect(handler.rejected(new Error('request failed'))).rejects.toThrow('request failed');
  });
});
