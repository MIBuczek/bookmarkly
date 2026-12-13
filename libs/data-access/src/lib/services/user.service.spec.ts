import { axiosInstance, API_URLS } from './utils';
import userServices from './user.service';

jest.mock('./utils', () => ({
  API_URLS: {
    USER_SETTINGS_URL: '/user-settings',
  },
  axiosInstance: {
    patch: jest.fn(),
  },
}));

const mockedPatch = axiosInstance.patch as jest.Mock;

describe('userServices', () => {
  beforeEach(() => jest.clearAllMocks());

  it('updates user settings', async () => {
    const payload = { settings: { fontSize: 20 } };
    mockedPatch.mockResolvedValue({ data: { message: 'ok' } });

    await expect(userServices.updateUserSettings(payload)).resolves.toEqual({ message: 'ok' });
    expect(mockedPatch).toHaveBeenCalledWith(API_URLS.USER_SETTINGS_URL, payload);
  });

  it('wraps request errors with the method name', async () => {
    mockedPatch.mockRejectedValue(new Error('network'));

    await expect(userServices.updateUserSettings({ settings: { fontSize: 20 } })).rejects.toThrow(
      '[updateUserSettings]',
    );
  });
});
