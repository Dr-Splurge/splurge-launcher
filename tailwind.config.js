/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: '#1a1025',
          light: '#2a1a3a',
          dark: '#0d0816',
        },
        accent: {
          DEFAULT: '#c252ff',
          hover: '#d580ff',
        },
        muted: '#8a7a9e',
      },
      fontFamily: {
        sans: ['"Segoe UI Variable Display"', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
    }
  },
  plugins: []
}
