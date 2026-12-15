import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { TLink } from '@bookmarkly/shared/types';
import ActionLinkItemBottomSheet from './ActionLinkItemBottomSheet';
import { renderWithProviders } from '../../../../test-utils';

jest.mock('@bookmarkly/ui', () => {
  const actual = jest.requireActual('@bookmarkly/ui');
  const React = require('react');
  const { View } = require('react-native');

  return {
    ...actual,
    BottomSheet: ({ visible, children }: { visible?: boolean; children?: React.ReactNode }) =>
      visible ? React.createElement(View, { testID: 'action-sheet' }, children) : null,
  };
});

describe('ActionLinkItemBottomSheet', () => {
  it('handles a missing link URL and delete action', async () => {
    const handleDeleteModalConfirmation = jest.fn();
    const { getByText } = await renderWithProviders(
      <ActionLinkItemBottomSheet
        link={undefined as unknown as TLink}
        showActions
        handleActionBottomSheet={jest.fn()}
        handleDeleteModalConfirmation={handleDeleteModalConfirmation}
      />,
    );

    expect(getByText('redirect_to_page')).toBeTruthy();
    await fireEvent.press(getByText('delete'));
    expect(handleDeleteModalConfirmation).toHaveBeenCalled();
  });
});
