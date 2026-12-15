import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { useToast } from 'react-native-toast-notifications';
import { linkServices } from '@bookmarkly/data-access';
import { NewLinkForm } from './NewLinkForm';
import { renderWithProviders } from '../../../../test-utils';

jest.mock('react-native-toast-notifications', () => ({
  useToast: jest.fn(),
}));

jest.mock('@bookmarkly/ui', () => {
  const actual = jest.requireActual('@bookmarkly/ui');
  const React = require('react');
  const { View } = require('react-native');

  return {
    ...actual,
    BottomSheet: ({ visible, children }: { visible?: boolean; children?: React.ReactNode }) =>
      visible ? React.createElement(View, { testID: 'new-link-sheet' }, children) : null,
  };
});

const mockedUseToast = useToast as jest.Mock;
const mockedGetStringAsync = Clipboard.getStringAsync as jest.Mock;
const mockShowToast = jest.fn();

const generatedMetadata = {
  id: 'generated-1',
  userPhone: '+48123456789',
  url: 'https://example.com',
  title: 'Generated title',
  description: 'Generated description',
  image: '',
  logo: '',
  author: '',
  source: '',
  read: false,
  comments: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  keywords: ['generated'],
};

describe('NewLinkForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseToast.mockReturnValue({ show: mockShowToast });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('validates the URL before generating metadata', async () => {
    const generateSpy = jest.spyOn(linkServices, 'generateMetadata');
    const queries = await renderWithProviders(<NewLinkForm visible onRequestClose={jest.fn()} />);

    await fireEvent.press(queries.getByText('generate_metadata'));

    await waitFor(() => expect(queries.getByText('url_required')).toBeTruthy());
    expect(generateSpy).not.toHaveBeenCalled();

    await fireEvent.changeText(queries.getByPlaceholderText('past_url_address'), 'not-a-url');
    await fireEvent.press(queries.getByText('generate_metadata'));

    await waitFor(() => expect(queries.getByText('url_pattern')).toBeTruthy());
    expect(generateSpy).not.toHaveBeenCalled();
  });

  it('generates metadata and shows the link form', async () => {
    const generateSpy = jest.spyOn(linkServices, 'generateMetadata').mockResolvedValue({ data: generatedMetadata });
    const queries = await renderWithProviders(<NewLinkForm visible onRequestClose={jest.fn()} />);

    await fireEvent.changeText(queries.getByPlaceholderText('past_url_address'), 'https://example.com');
    await fireEvent.press(queries.getByText('generate_metadata'));

    await waitFor(() => expect(generateSpy).toHaveBeenCalledWith('https://example.com'));
    expect(queries.getByDisplayValue('Generated title')).toBeTruthy();
    expect(queries.queryByText('generate_metadata')).toBeNull();
    expect(queries.getByPlaceholderText('past_url_address').props['editable']).toBe(false);
  });

  it('shows an error when metadata generation fails', async () => {
    jest.spyOn(linkServices, 'generateMetadata').mockRejectedValue(new Error('network'));
    const queries = await renderWithProviders(<NewLinkForm visible onRequestClose={jest.fn()} />);

    await fireEvent.changeText(queries.getByPlaceholderText('past_url_address'), 'https://example.com');
    await fireEvent.press(queries.getByText('generate_metadata'));

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('[Error] : Metadata could not be generated', { type: 'error' });
    });
    expect(queries.getByText('generate_metadata')).toBeTruthy();
    expect(console.error).toHaveBeenCalledWith('Error generating metadata: ', expect.any(Error));
  });

  it('pastes a URL and clears it', async () => {
    mockedGetStringAsync.mockResolvedValue('https://pasted.example.com');
    const queries = await renderWithProviders(<NewLinkForm visible onRequestClose={jest.fn()} />);

    await fireEvent.press(queries.getAllByTestId('vector-icon')[0]);

    await waitFor(() =>
      expect(queries.getByPlaceholderText('past_url_address').props['value']).toBe('https://pasted.example.com'),
    );

    await fireEvent.press(queries.getAllByTestId('vector-icon')[0]);

    expect(queries.getByPlaceholderText('past_url_address').props['value']).toBe('');
  });

  it('resets and closes from cancel', async () => {
    const onRequestClose = jest.fn();
    const queries = await renderWithProviders(<NewLinkForm visible onRequestClose={onRequestClose} />);

    await fireEvent.changeText(queries.getByPlaceholderText('past_url_address'), 'https://example.com');
    await fireEvent.press(queries.getByText('cancel'));

    expect(onRequestClose).toHaveBeenCalled();
    expect(queries.getByPlaceholderText('past_url_address').props['value']).toBe('');
  });

  it('closes the link form after metadata is generated', async () => {
    jest.spyOn(linkServices, 'generateMetadata').mockResolvedValue({ data: generatedMetadata });
    const onRequestClose = jest.fn();
    const queries = await renderWithProviders(<NewLinkForm visible onRequestClose={onRequestClose} />);

    await fireEvent.changeText(queries.getByPlaceholderText('past_url_address'), 'https://example.com');
    await fireEvent.press(queries.getByText('generate_metadata'));
    await waitFor(() => expect(queries.getByDisplayValue('Generated title')).toBeTruthy());
    await fireEvent.press(queries.getByText('cancel'));

    expect(onRequestClose).toHaveBeenCalled();
  });
});
