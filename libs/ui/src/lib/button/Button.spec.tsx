import React from 'react';
import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderWithProviders } from '../../../test-utils';
import { Button } from './Button';

describe('Button', () => {
  it('renders a title and calls onPress', async () => {
    const onPress = jest.fn();
    const { getByText } = await renderWithProviders(<Button type="primary" title="Save" onPress={onPress} />);

    await fireEvent.press(getByText('Save'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders children and supports disabled state', async () => {
    const onPress = jest.fn();
    const { getByText } = await renderWithProviders(
      <Button type="secondary" disabled onPress={onPress}>
        <Text>Continue</Text>
      </Button>,
    );

    await fireEvent.press(getByText('Continue'));

    expect(onPress).not.toHaveBeenCalled();
  });
});
