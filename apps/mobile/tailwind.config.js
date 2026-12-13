/** @type {import('tailwindcss').Config} */
const { baseColors } = require('./assets/theme/base-theme');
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
