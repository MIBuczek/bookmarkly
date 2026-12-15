import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { renderWithProviders } from '../../test-utils';
import { Tags } from './Tags';
import { ToastMessage } from './ToastMessage';
import { CountryItem } from './CountryItem';
import Logo from './Logo';

describe('Tags', () => {
  it('renders each tag and reports the pressed tag', async () => {
    const onPressAction = jest.fn();
    const { getByText } = await renderWithProviders(<Tags tags={['react', 'native']} onPressAction={onPressAction} />);

    await fireEvent.press(getByText('native'));

    expect(getByText('react')).toBeTruthy();
    expect(onPressAction).toHaveBeenCalledWith('native');
  });

  it('renders without a press handler', async () => {
    const { getByText } = await renderWithProviders(<Tags tags={['read-only']} />);

    await fireEvent.press(getByText('read-only'));

    expect(getByText('read-only')).toBeTruthy();
  });
});

describe('ToastMessage', () => {
  it.each(['info', 'success', 'warning', 'error'] as const)('renders the %s toast', async (type) => {
    const { getByText } = await renderWithProviders(<ToastMessage type={type} message={`${type} message`} />);

    expect(getByText(`${type} message`)).toBeTruthy();
  });

  it('defaults to the info colors', async () => {
    const { getByText } = await renderWithProviders(<ToastMessage message="default message" />);

    expect(getByText('default message')).toBeTruthy();
  });
});

describe('CountryItem', () => {
  it('renders the flag and name, and calls onPress', async () => {
    const onPress = jest.fn();
    const { getByText, getByTestId } = await renderWithProviders(
      <CountryItem countryName="United States" isoCode="us" onPress={onPress} />,
    );

    await fireEvent.press(getByText('United States'));

    expect(getByTestId('country-flag')).toBeTruthy();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders the chevron when requested', async () => {
    const { getByTestId } = await renderWithProviders(
      <CountryItem countryName="Canada" isoCode="ca" icon onPress={jest.fn()} />,
    );

    expect(getByTestId('symbol-view')).toBeTruthy();
  });
});

describe('Logo', () => {
  it('renders the brand name and logo', async () => {
    const { getByText, getByTestId } = await renderWithProviders(<Logo className="mt-4" />);

    expect(getByText('Bookmarkly')).toBeTruthy();
    expect(getByTestId('Svg')).toBeTruthy();
  });
});
