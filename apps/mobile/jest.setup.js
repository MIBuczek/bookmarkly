require('react-native-gesture-handler/jestSetup');

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

jest.mock('@dicebear/core', () => ({
  createAvatar: jest.fn(() => ({ toString: () => '<svg />', toDataUri: () => 'data:image/svg+xml,<svg />' })),
}));

jest.mock('@dicebear/collection', () => ({ lorelei: {} }));

jest.mock('expo-clipboard', () => ({
  getStringAsync: jest.fn(),
  setStringAsync: jest.fn(),
}));

jest.mock('expo-device', () => ({ isDevice: true }));

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', languageTag: 'en-US', regionCode: 'US' }],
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
  AndroidImportance: { MAX: 5 },
}));

jest.mock('react-native-mmkv', () => {
  const store = new Map();
  return {
    MMKV: class {
      get size() {
        return store.size;
      }
      set(key, value) {
        store.set(key, value);
      }
      getString(key) {
        return store.get(key);
      }
      delete(key) {
        store.delete(key);
      }
      clearAll() {
        store.clear();
      }
      getAllKeys() {
        return Array.from(store.keys());
      }
    },
  };
});

jest.mock('redux-persist', () => {
  const actual = jest.requireActual('redux-persist');
  return {
    ...actual,
    persistStore: jest.fn(() => ({
      pause: jest.fn(),
      flush: jest.fn().mockResolvedValue([]),
      purge: jest.fn().mockResolvedValue([]),
    })),
  };
});

const { persistor } = require('@bookmarkly/data-access');

afterAll(() => {
  persistor.pause();
});
