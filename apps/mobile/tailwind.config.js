/** @type {import('tailwindcss').Config} */
const baseColors = require('../../libs/shared/utils/src/lib/theme/base-theme.json');
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
    './screens/**/*.{js,jsx,ts,tsx}',
    '../../libs/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        ...baseColors.colors,
      },
    },
  },
  plugins: [],
};
