import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { Tags } from '@bookmarkly/ui';
import { renderWithProviders } from '../test-utils';

describe('Tags', () => {
  it('renders each tag and reports the pressed tag', async () => {
    const onPressAction = jest.fn();
    const { getByText } = await renderWithProviders(<Tags tags={['react', 'native']} onPressAction={onPressAction} />);

    expect(getByText('react')).toBeTruthy();
    expect(getByText('native')).toBeTruthy();

    fireEvent.press(getByText('native'));

    expect(onPressAction).toHaveBeenCalledWith('native');
  });
});
