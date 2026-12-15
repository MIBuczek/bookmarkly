import React from 'react';
import { render } from '@testing-library/react-native';
import { AvatarSvg } from './AvatarIcon';
import { CompleteLink } from './CompleteLink';
import { FacebookIcon } from './FacebookIcon';
import { GoogleIcon } from './GoogleIcon';
import { LinkContent } from './LinkContent';
import { LogoIcon } from './LogoIcon';
import { PastLink } from './PastLink';
import { StartIcon } from './StartIcon';

describe('SVG illustrations', () => {
  it.each([
    ['CompleteLink', <CompleteLink width={100} height={100} />],
    ['FacebookIcon', <FacebookIcon width={100} height={100} />],
    ['GoogleIcon', <GoogleIcon width={100} height={100} />],
    ['LinkContent', <LinkContent width={100} height={100} />],
    ['PastLink', <PastLink width={100} height={100} />],
    ['StartIcon', <StartIcon width={20} height={20} />],
  ])('renders %s', async (_name, element) => {
    const { getAllByTestId } = await render(element);

    expect(getAllByTestId('Svg').length).toBeGreaterThan(0);
  });

  it('renders the logo with default and explicit dimensions', async () => {
    const { getAllByTestId } = await render(
      <>
        <LogoIcon />
        <LogoIcon width={20} height={30} />
      </>,
    );

    expect(getAllByTestId('Svg')).toHaveLength(2);
  });

  it('renders an avatar data URI', async () => {
    const { getByTestId, rerender } = await render(<AvatarSvg options={{ seed: 'user' }} />);

    expect(getByTestId('SvgUri').props.uri).toBe('data:image/svg+xml;utf8,<svg />');
    expect(getByTestId('SvgUri').props.width).toBe(100);

    await rerender(<AvatarSvg options={{ seed: 'user' }} size={48} />);
    expect(getByTestId('SvgUri').props.width).toBe(48);
  });
});
