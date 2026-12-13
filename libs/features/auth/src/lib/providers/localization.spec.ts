import * as Localization from 'expo-localization';
import { getSystemLanguage } from './localization';

jest.mock('expo-localization', () => ({
  getLocales: jest.fn(),
}));

const mockedGetLocales = Localization.getLocales as jest.Mock;

describe('getSystemLanguage', () => {
  it('returns the primary locale details', () => {
    mockedGetLocales.mockReturnValue([{ languageCode: 'en', languageTag: 'en-US', regionCode: 'US' }] as never);

    expect(getSystemLanguage()).toEqual({
      languageCode: 'en',
      languageTag: 'en-US',
      regionCode: 'US',
    });
  });

  it('handles an empty locale list', () => {
    mockedGetLocales.mockReturnValue([] as never);

    expect(getSystemLanguage()).toEqual({
      languageCode: undefined,
      languageTag: undefined,
      regionCode: undefined,
    });
  });
});
