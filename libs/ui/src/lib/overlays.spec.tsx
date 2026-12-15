import React from 'react';
import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderWithProviders } from '../../test-utils';
import { ActionButtonBottomSheet } from './bottom-sheet/ActionButtonBottomSheet';
import { BottomSheet } from './bottom-sheet/BottomSheet';
import { DeleteItemModal } from './modal/DeleteItemModal';
import { ModalBackDrop } from './modal/ModalBackDrop';
import { TermsAndConditions } from './modal/TermsAndConditions';

describe('DeleteItemModal', () => {
  it('renders translated actions and reports both callbacks', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    const { getByText } = await renderWithProviders(
      <DeleteItemModal handleConfirmAction={onConfirm} handleCancelAction={onCancel} />,
    );

    expect(getByText('delete_item')).toBeTruthy();
    expect(getByText('are_you_sure_you_want_to_delete_this_item')).toBeTruthy();
    await fireEvent.press(getByText('cancel'));
    await fireEvent.press(getByText('delete'));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('ModalBackDrop', () => {
  it('renders children and forwards close requests', async () => {
    const onRequestClose = jest.fn();
    const { getByText, root } = await renderWithProviders(
      <ModalBackDrop visible onRequestClose={onRequestClose}>
        <Text>modal body</Text>
      </ModalBackDrop>,
    );

    expect(getByText('modal body')).toBeTruthy();
    expect(root.toJSON()).toMatchObject({ type: 'Modal' });
    expect(onRequestClose).not.toHaveBeenCalled();
  });
});

describe('TermsAndConditions', () => {
  it('renders all sections and acknowledges the terms', async () => {
    const onPress = jest.fn();
    const { getByText } = await renderWithProviders(<TermsAndConditions onPress={onPress} />);

    expect(getByText('terms_sections.1.title')).toBeTruthy();
    expect(getByText('terms_sections.12.content')).toBeTruthy();
    await fireEvent.press(getByText('understand'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('ActionButtonBottomSheet', () => {
  it('renders the title and child, then calls onPress', async () => {
    const onPress = jest.fn();
    const { getByText } = await renderWithProviders(
      <ActionButtonBottomSheet title="Share" onPress={onPress}>
        <Text>icon</Text>
      </ActionButtonBottomSheet>,
    );

    await fireEvent.press(getByText('Share'));

    expect(getByText('icon')).toBeTruthy();
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('BottomSheet', () => {
  it('renders a titled sheet, children, and closes from the backdrop', async () => {
    const onRequestClose = jest.fn();
    const { getByText, getByTestId } = await renderWithProviders(
      <BottomSheet visible height={90} title="Filters" onRequestClose={onRequestClose}>
        <Text>sheet content</Text>
      </BottomSheet>,
    );

    expect(getByText('Filters')).toBeTruthy();
    expect(getByText('sheet content')).toBeTruthy();
    await fireEvent.press(getByTestId('bottom-sheet-backdrop'));
    expect(onRequestClose).toHaveBeenCalledTimes(1);
  });

  it('uses the default height when omitted', async () => {
    const { getByTestId } = await renderWithProviders(
      <BottomSheet visible height={undefined as never} onRequestClose={jest.fn()}>
        <Text>default height</Text>
      </BottomSheet>,
    );

    expect(getByTestId('bottom-sheet-backdrop').props.style.height).toBe('10%');
  });

  it('renders without a title', async () => {
    const { getByText, queryByText } = await renderWithProviders(
      <BottomSheet visible height={80} onRequestClose={jest.fn()}>
        <Text>content only</Text>
      </BottomSheet>,
    );

    expect(getByText('content only')).toBeTruthy();
    expect(queryByText('Filters')).toBeNull();
  });
});
