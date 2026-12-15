import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { ExternalLink } from './ExternalLink';
import { HapticTab } from './HapticTab';
import { IconSymbol as IconSymbolIOS } from './IconSymbol.ios';
import BlurTabBarBackground, { useBottomTabOverflow as useIOSBottomTabOverflow } from './TabBarBackground.ios';

const { IconSymbol: IconSymbolFallback } = require('./IconSymbol.tsx') as typeof import('./IconSymbol');
const { default: TabBarBackground, useBottomTabOverflow } =
  require('./TabBarBackground.tsx') as typeof import('./TabBarBackground');

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ExternalLink', () => {
  it('prevents default and opens the URL in the browser', async () => {
    const { getByText } = await render(
      <ExternalLink href="https://example.com">
        <Text>Docs</Text>
      </ExternalLink>,
    );
    const preventDefault = jest.fn();

    await fireEvent.press(getByText('Docs'), { preventDefault });

    expect(preventDefault).toHaveBeenCalled();
    await waitFor(() => expect(openBrowserAsync).toHaveBeenCalledWith('https://example.com'));
  });
});

describe('IconSymbol', () => {
  it('maps known SF Symbols to Material icons', async () => {
    const { getByTestId } = await render(<IconSymbolFallback name="house.fill" color="#111" />);

    expect(getByTestId('material-icon').props.name).toBe('home');
  });

  it('falls back to help-outline for unknown symbols', async () => {
    const { getByTestId } = await render(<IconSymbolFallback name="unknown.symbol" color="#111" size={30} />);

    expect(getByTestId('material-icon').props.name).toBe('help-outline');
    expect(getByTestId('material-icon').props.size).toBe(30);
  });

  it('uses default iOS symbol size and weight', async () => {
    const { getByTestId } = await render(<IconSymbolIOS name="house.fill" color="#111" />);

    expect(getByTestId('symbol-view').props.weight).toBe('regular');
    expect(getByTestId('symbol-view').props.style).toEqual([{ width: 24, height: 24 }, undefined]);
  });

  it('renders the iOS symbol variant', async () => {
    const { getByTestId } = await render(<IconSymbolIOS name="house.fill" color="#111" size={32} />);

    expect(getByTestId('symbol-view').props.tintColor).toBe('#111');
    expect(getByTestId('symbol-view').props.style).toEqual([{ width: 32, height: 32 }, undefined]);
  });
});

describe('HapticTab', () => {
  it('fires haptics on iOS press-in and forwards the callback', async () => {
    const onPressIn = jest.fn();
    const { getByTestId } = await render(<HapticTab testID="tab" onPressIn={onPressIn} />);

    await fireEvent(getByTestId('tab'), 'pressIn', { nativeEvent: {} });

    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
    expect(onPressIn).toHaveBeenCalled();
  });
});

describe('TabBarBackground', () => {
  it('provides the non-iOS fallback', async () => {
    const { result } = await renderHook(() => useBottomTabOverflow());

    expect(TabBarBackground).toBeUndefined();
    expect(result.current).toBe(0);
  });

  it('renders the iOS blur background and reports overflow', async () => {
    const { getByTestId } = await render(<BlurTabBarBackground />);
    const { result } = await renderHook(() => useIOSBottomTabOverflow());

    expect(getByTestId('blur-view')).toBeTruthy();
    expect(result.current).toBe(90);
  });
});
