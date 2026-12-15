import { LOCAL_STORAGE_KEY, localAppStorage } from '@/providers/local-app-storage';

type StorageInternals = {
  storage: {
    getString: (key: string) => string | undefined;
    set: (key: string, value: string) => void;
    delete: (key: string) => void;
    clearAll: () => void;
  };
};

const storage = (localAppStorage as unknown as StorageInternals).storage;

describe('localAppStorage', () => {
  beforeEach(() => {
    localAppStorage.clearAllData();
    jest.restoreAllMocks();
  });

  it('reads, writes, deletes, and clears local values', () => {
    expect(localAppStorage.getLocalData(LOCAL_STORAGE_KEY.THEME)).toBeNull();

    localAppStorage.setLocalData(LOCAL_STORAGE_KEY.THEME, 'dark');
    expect(localAppStorage.getLocalData(LOCAL_STORAGE_KEY.THEME)).toBe('dark');
    expect(localAppStorage.getSize()).toBe(1);

    localAppStorage.deleteLocalData(LOCAL_STORAGE_KEY.THEME);
    expect(localAppStorage.getLocalData(LOCAL_STORAGE_KEY.THEME)).toBeNull();

    localAppStorage.setLocalData(LOCAL_STORAGE_KEY.FONT_SIZE, 14);
    localAppStorage.clearAllData();
    expect(localAppStorage.getSize()).toBe(0);
  });

  it('wraps read errors', () => {
    jest.spyOn(storage, 'getString').mockImplementation(() => {
      throw new Error('read failed');
    });

    expect(() => localAppStorage.getLocalData(LOCAL_STORAGE_KEY.THEME)).toThrow('[getStorageData]');
  });

  it('wraps write errors', () => {
    jest.spyOn(storage, 'set').mockImplementation(() => {
      throw new Error('write failed');
    });

    expect(() => localAppStorage.setLocalData(LOCAL_STORAGE_KEY.THEME, 'dark')).toThrow('[setLocalStorageData]');
  });

  it('wraps delete errors', () => {
    jest.spyOn(storage, 'delete').mockImplementation(() => {
      throw new Error('delete failed');
    });

    expect(() => localAppStorage.deleteLocalData(LOCAL_STORAGE_KEY.THEME)).toThrow('[deleteLocalStorageData]');
  });
});
