describe('device-info', () => {
  afterEach(() => {
    jest.dontMock('react-native');
    jest.resetModules();
  });

  it('detects Android', () => {
    jest.isolateModules(() => {
      jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }));

      const { IS_ANDROID, IS_IOS } = require('./device-info') as typeof import('./device-info');

      expect(IS_ANDROID).toBe(true);
      expect(IS_IOS).toBe(false);
    });
  });

  it('detects iOS', () => {
    jest.isolateModules(() => {
      jest.doMock('react-native', () => ({ Platform: { OS: 'ios' } }));

      const { IS_ANDROID, IS_IOS } = require('./device-info') as typeof import('./device-info');

      expect(IS_ANDROID).toBe(false);
      expect(IS_IOS).toBe(true);
    });
  });
});
