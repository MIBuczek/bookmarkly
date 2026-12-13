export type TextType = 'default' | 'title' | 'subtitle' | 'link';
export type TextSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | number;

export function getTextStyle(type: TextType = 'default') {
  const base = 'font-sans font-normal';

  switch (type) {
    case 'title':
      return `${base} text-dark-800 dark:text-gray-300 text-2xl font-bold`;
    case 'subtitle':
      return `${base} text-dark-800 dark:text-gray-300 text-xl font-semibold`;
    case 'link':
      return `${base} text-blue-600 dark:text-blue-400`;
    default:
      return `${base} text-dark-700 dark:text-gray-400`;
  }
}

export function getFontFamily(type: TextType = 'default') {
  switch (type) {
    case 'title':
      return 'InterBold';
    case 'subtitle':
      return 'InterSemiBold';
    default:
      return 'InterRegular';
  }
}

export function getFontSize(size: TextSize, baseFontSize = 14) {
  switch (size) {
    case '3xl':
      return baseFontSize * 1.75;
    case '2xl':
      return baseFontSize * 1.5;
    case 'xl':
      return baseFontSize * 1.25;
    case 'lg':
      return baseFontSize * 1.125;
    case 'md':
      return baseFontSize;
    case 'sm':
      return baseFontSize * 0.875;
    case 'xs':
      return baseFontSize * 0.715;
    default:
      return size;
  }
}
