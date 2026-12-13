import { reduxStorage } from './storage';

jest.mock('react-native-mmkv', () => {
  const store = new Map<string, string | number | boolean>();

  class MMKV {
    get size() {
      return store.size;
    }

    set(key: string, value: string | number | boolean) {
      store.set(key, value);
    }

    getString(key: string) {
      const value = store.get(key);
      return typeof value === 'string' ? value : undefined;
    }

    delete(key: string) {
      store.delete(key);
    }

    clearAll() {
      store.clear();
    }
  }

  return { MMKV };
});

describe('reduxStorage', () => {
  it('persists, reads, removes, and clears values', async () => {
    await expect(reduxStorage.setItem('key', 'value')).resolves.toBe(true);
    await expect(reduxStorage.getItem('key')).resolves.toBe('value');
    await expect(reduxStorage.getTotalSize()).resolves.toBe(1);

    await reduxStorage.removeItem('key');
    await expect(reduxStorage.getItem('key')).resolves.toBeUndefined();

    await reduxStorage.setItem('key-2', 'value-2');
    await reduxStorage.clearStorage();
    await expect(reduxStorage.getTotalSize()).resolves.toBe(0);
  });
});
