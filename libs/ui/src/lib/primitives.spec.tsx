import React from 'react';
import { Platform, StatusBar, Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import type { TUser } from '@bookmarkly/shared/types';
import { userSlice } from '@bookmarkly/data-access';
import { createTestStore, renderWithProviders } from '../../test-utils';
import { Collapsible } from './ui/Collapsible';
import { ErrorText } from './ui/ErrorText';
import { FadeInView } from './ui/FadeInView';
import { HelloWave } from './ui/HelloWave';
import { Input } from './ui/Input';
import { ScreenContainer } from './ui/ScreenContainer';
import { ThemedText } from './ui/ThemedText';
import { ThemedView } from './ui/ThemedView';

const user = {
  id: 'user-1',
  phone: '+10000000000',
  tokenVersion: 1,
  email: 'user@example.com',
  name: 'User',
  settings: {
    avatar: '',
    fontSize: 20,
    notification: 'granted',
    appearance: 'light',
    language: 'en',
  },
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
} as TUser;

describe('ThemedText', () => {
  it('uses the default font size without a persisted user', async () => {
    const { getByText } = await renderWithProviders(<ThemedText size="md">Hello</ThemedText>);

    expect(getByText('Hello').props.style).toMatchObject({ fontFamily: 'InterRegular', fontSize: 14 });
  });

  it('uses the persisted font size and type font', async () => {
    const store = createTestStore({
      user: { ...userSlice.getInitialState(), user },
    });
    const { getByText } = await renderWithProviders(
      <ThemedText type="title" size="md">
        Hello
      </ThemedText>,
      { store },
    );

    expect(getByText('Hello').props.style).toMatchObject({ fontFamily: 'InterBold', fontSize: 20 });
  });
});

describe('ThemedView', () => {
  it('renders children and forwards props', async () => {
    const { getByTestId } = await renderWithProviders(
      <ThemedView testID="themed-view" className="custom">
        <Text>content</Text>
      </ThemedView>,
    );

    expect(getByTestId('themed-view')).toBeTruthy();
  });
});

describe('ErrorText', () => {
  it('renders the translated error message', async () => {
    const { getByText } = await renderWithProviders(<ErrorText errorMsg="required" />);

    expect(getByText('required')).toBeTruthy();
  });
});

describe('Input', () => {
  it('renders a label, placeholder, children, and reports changes', async () => {
    const onChangeText = jest.fn();
    const { getByText, getByPlaceholderText } = await renderWithProviders(
      <Input label="Email" placeholder="you@example.com" value="" onChangeText={onChangeText}>
        <Text>suffix</Text>
      </Input>,
    );

    await fireEvent.changeText(getByPlaceholderText('you@example.com'), 'user@example.com');

    expect(getByText('Email')).toBeTruthy();
    expect(getByText('suffix')).toBeTruthy();
    expect(onChangeText).toHaveBeenCalledWith('user@example.com');
  });

  it('supports disabled, multiline, and error states', async () => {
    const { getByPlaceholderText, getByText } = await renderWithProviders(
      <Input
        placeholder="notes"
        value="text"
        onChangeText={jest.fn()}
        disabled
        multiline
        numberOfLines={4}
        error={{ message: 'required' } as never}
      />,
    );

    const input = getByPlaceholderText('notes');
    expect(input.props.editable).toBe(false);
    expect(input.props.multiline).toBe(true);
    expect(getByText('required')).toBeTruthy();
  });

  it('handles an error without a message', async () => {
    const { queryByText } = await renderWithProviders(
      <Input placeholder="notes" value="" onChangeText={jest.fn()} error={{ message: '' } as never} />,
    );

    expect(queryByText('required')).toBeNull();
  });
});

describe('ScreenContainer', () => {
  const originalOS = Platform.OS;
  const originalHeight = StatusBar.currentHeight;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    StatusBar.currentHeight = originalHeight;
  });

  it('uses iOS padding without bottom tabs', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    const { getByTestId } = await renderWithProviders(
      <ScreenContainer>
        <Text>screen</Text>
      </ScreenContainer>,
    );

    expect(getByTestId('safe-area-view').props.style).toMatchObject({
      paddingTop: 0,
      paddingBottom: 0,
      paddingHorizontal: 16,
    });
  });

  it('uses Android bottom padding without tabs', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    StatusBar.currentHeight = 24;
    const { getByTestId } = await renderWithProviders(
      <ScreenContainer>
        <Text>screen</Text>
      </ScreenContainer>,
    );

    expect(getByTestId('safe-area-view').props.style.paddingBottom).toBe(8);
  });

  it('uses iOS bottom-tab padding', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    const { getByTestId } = await renderWithProviders(
      <ScreenContainer withBottomTabs>
        <Text>screen</Text>
      </ScreenContainer>,
    );

    expect(getByTestId('safe-area-view').props.style.paddingBottom).toBe(50);
  });

  it('uses Android status bar and bottom-tab padding', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    StatusBar.currentHeight = 24;
    const { getByTestId } = await renderWithProviders(
      <ScreenContainer withBottomTabs>
        <Text>screen</Text>
      </ScreenContainer>,
    );

    expect(getByTestId('safe-area-view').props.style).toMatchObject({
      paddingTop: 24,
      paddingBottom: 58,
    });
  });

  it('falls back to zero Android status bar height', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    StatusBar.currentHeight = undefined;
    const { getByTestId } = await renderWithProviders(
      <ScreenContainer withBottomTabs>
        <Text>screen</Text>
      </ScreenContainer>,
    );

    expect(getByTestId('safe-area-view').props.style.paddingTop).toBe(0);
  });
});

describe('Collapsible', () => {
  it('toggles its children on press', async () => {
    const { getByText, queryByText } = await renderWithProviders(
      <Collapsible title="Details">
        <Text>Body</Text>
      </Collapsible>,
    );

    expect(queryByText('Body')).toBeNull();
    await fireEvent.press(getByText('Details'));
    expect(getByText('Body')).toBeTruthy();
    await fireEvent.press(getByText('Details'));
    expect(queryByText('Body')).toBeNull();
  });
});

describe('FadeInView', () => {
  it('renders active and inactive states', async () => {
    const { getByText, rerender } = await renderWithProviders(
      <FadeInView isActive>
        <Text>visible</Text>
      </FadeInView>,
    );

    expect(getByText('visible')).toBeTruthy();
    await rerender(
      <FadeInView isActive={false}>
        <Text>hidden</Text>
      </FadeInView>,
    );
    expect(getByText('hidden', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('HelloWave', () => {
  it('renders the wave emoji', async () => {
    const { getByText } = await renderWithProviders(<HelloWave />);

    expect(getByText('👋')).toBeTruthy();
  });
});
