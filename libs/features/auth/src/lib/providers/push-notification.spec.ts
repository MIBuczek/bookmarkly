import * as Notifications from 'expo-notifications';
import { checkPushNotificationsStatus, registerForPushNotificationsAsync } from './push-notification';

let mockIsDevice = true;

jest.mock('expo-device', () => ({
  get isDevice() {
    return mockIsDevice;
  },
}));

jest.mock('expo-notifications', () => ({
  PermissionStatus: {
    UNDETERMINED: 'undetermined',
    GRANTED: 'granted',
    DENIED: 'denied',
  },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: {
    MAX: 5,
  },
}));

jest.mock('react-native', () => ({
  Platform: {
    OS: 'ios',
  },
}));

const mockedGetPermissions = Notifications.getPermissionsAsync as jest.Mock;
const mockedRequestPermissions = Notifications.requestPermissionsAsync as jest.Mock;
const mockedGetExpoPushToken = Notifications.getExpoPushTokenAsync as jest.Mock;
const mockedSetNotificationChannel = Notifications.setNotificationChannelAsync as jest.Mock;
const platform = jest.requireMock('react-native').Platform as { OS: string };

afterEach(() => {
  mockIsDevice = true;
  platform.OS = 'ios';
  jest.restoreAllMocks();
});

describe('checkPushNotificationsStatus', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns the existing permission status', async () => {
    mockedGetPermissions.mockResolvedValue({ status: 'granted' });

    await expect(checkPushNotificationsStatus()).resolves.toBe('granted');
  });

  it('returns undetermined when running on a simulator', async () => {
    mockIsDevice = false;
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(checkPushNotificationsStatus()).resolves.toBe('undetermined');
    expect(mockedGetPermissions).not.toHaveBeenCalled();
  });
});

describe('registerForPushNotificationsAsync', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns the Expo push token when permission is granted', async () => {
    mockedGetPermissions.mockResolvedValue({ status: 'granted' });
    mockedGetExpoPushToken.mockResolvedValue({ data: 'expo-token' });

    await expect(registerForPushNotificationsAsync()).resolves.toBe('expo-token');
  });

  it('requests permission and returns undefined when it is denied', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockedGetPermissions.mockResolvedValue({ status: 'denied' });
    mockedRequestPermissions.mockResolvedValue({ status: 'denied' });

    await expect(registerForPushNotificationsAsync()).resolves.toBeUndefined();
    expect(mockedRequestPermissions).toHaveBeenCalled();
    expect(mockedGetExpoPushToken).not.toHaveBeenCalled();
  });

  it('returns undefined on a simulator', async () => {
    mockIsDevice = false;
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(registerForPushNotificationsAsync()).resolves.toBeUndefined();
    expect(mockedGetPermissions).not.toHaveBeenCalled();
  });

  it('registers the Android notification channel', async () => {
    platform.OS = 'android';
    mockedGetPermissions.mockResolvedValue({ status: 'granted' });
    mockedGetExpoPushToken.mockResolvedValue({ data: 'expo-token' });

    await expect(registerForPushNotificationsAsync()).resolves.toBe('expo-token');
    expect(mockedSetNotificationChannel).toHaveBeenCalledWith('default', expect.objectContaining({ name: 'default' }));
  });
});
