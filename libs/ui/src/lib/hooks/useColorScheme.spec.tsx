import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const readScheme = (os: 'dark' | 'light' | null) => {
  let scheme: 'dark' | 'light' | undefined;

  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({
      useColorScheme: () => os,
    }));
    const { useColorScheme } = require('./useColorScheme') as typeof import('./useColorScheme');

    function Probe() {
      scheme = useColorScheme();
      return null;
    }

    act(() => {
      TestRenderer.create(<Probe />);
    });
  });

  return scheme;
};

describe('useColorScheme', () => {
  afterEach(() => {
    jest.dontMock('react-native');
    jest.resetModules();
  });

  it('returns dark when the system scheme is dark', () => {
    expect(readScheme('dark')).toBe('dark');
  });

  it('returns light for light and unknown schemes', () => {
    expect(readScheme('light')).toBe('light');
    expect(readScheme(null)).toBe('light');
  });
});
