jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: null }],
}));

describe('i18n', () => {
  it('falls back to English when the device language is unavailable', () => {
    let i18n: typeof import('@/i18n').default | undefined;

    jest.isolateModules(() => {
      i18n = require('@/i18n').default;
    });

    expect(i18n).toBeDefined();
    expect(i18n?.options.lng).toBe('en');
  });
});
