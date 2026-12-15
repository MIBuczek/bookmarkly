import React from 'react';
import { Text } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { renderWithProviders } from '../../../test-utils';
import { ActionButton } from './ActionButton';
import { ArrowBackButton } from './ArrowBackButton';
import FontButton from './FontButton';
import RedirectButton from './RedirectButton';
import { RoundButton } from './RoundButton';
import ThemeButton from './ThemeButton';

describe('ActionButton', () => {
  it('renders a title and child, then calls onPress', async () => {
    const onPress = jest.fn();
    const { getByText } = await renderWithProviders(
      <ActionButton title="Continue" onPress={onPress}>
        <Text>child</Text>
      </ActionButton>,
    );

    await fireEvent.press(getByText('Continue'));

    expect(getByText('child')).toBeTruthy();
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('ArrowBackButton', () => {
  it('forwards press and pressable props', async () => {
    const onPress = jest.fn();
    const { getByTestId } = await renderWithProviders(<ArrowBackButton testID="back" onPress={onPress} />);

    await fireEvent.press(getByTestId('back'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('FontButton', () => {
  it('calls onPress when enabled', async () => {
    const onPress = jest.fn();
    const { getByTestId } = await renderWithProviders(<FontButton icon="plus" disabled={false} onPress={onPress} />);

    await fireEvent.press(getByTestId('symbol-view'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not call onPress when disabled', async () => {
    const onPress = jest.fn();
    const { getByTestId } = await renderWithProviders(<FontButton icon="minus" disabled onPress={onPress} />);

    await fireEvent.press(getByTestId('symbol-view'));

    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('RedirectButton', () => {
  it('renders a title and opens the URL on press', async () => {
    const { getByText } = await renderWithProviders(<RedirectButton url="https://example.com" title="Docs" />);
    const preventDefault = jest.fn();

    await fireEvent.press(getByText('Docs'), { preventDefault });

    expect(preventDefault).toHaveBeenCalled();
    await waitFor(() => expect(openBrowserAsync).toHaveBeenCalledWith('https://example.com'));
  });
});

describe('RoundButton', () => {
  it('renders children and calls onPress', async () => {
    const onPress = jest.fn();
    const { getByText } = await renderWithProviders(
      <RoundButton onPress={onPress}>
        <Text>round</Text>
      </RoundButton>,
    );

    await fireEvent.press(getByText('round'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('ThemeButton', () => {
  it('renders active and inactive states and calls onPress', async () => {
    const onPress = jest.fn();
    const { getByTestId, rerender } = await renderWithProviders(
      <ThemeButton icon="sun.max" active onPress={onPress} />,
    );

    await fireEvent.press(getByTestId('symbol-view'));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<ThemeButton icon="moon" active={false} onPress={onPress} />);
    expect(getByTestId('symbol-view')).toBeTruthy();
  });
});
