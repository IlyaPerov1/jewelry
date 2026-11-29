/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F3F4F1',
        ink: { DEFAULT: '#1B2430', soft: '#5B6573' },
        brand: { DEFAULT: '#0E4D4A', dark: '#0A3836', soft: '#DCEBE9' },
        brass: { DEFAULT: '#A87F3B', soft: '#F1E7D3' },
        danger: { DEFAULT: '#9B2C2C', soft: '#F6DEDE' },
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'system-ui', '-apple-system', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
