/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        night: '#150B2E',
        gold: { DEFAULT: '#FFC93C', dark: '#3A2500' },
      },
      fontFamily: { display: ['Fredoka_700Bold'] },
    },
  },
  plugins: [],
};
