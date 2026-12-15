import path from 'node:path';
import type { Config } from 'tailwindcss';

const config: Config = {
  content: [path.join(__dirname, 'src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      colors: {
        ivory: { DEFAULT: '#FAF9F6', 200: '#F5F3EE', 300: '#EDEAE3' },
        mist: '#E5E5EA',
        steel: '#8E8E93',
        graphite: { DEFAULT: '#2C2C2E', 900: '#1C1C1E', 700: '#3A3A3C', 500: '#48484A' },
        bronze: { DEFAULT: '#9A7748', 300: '#C9AD84', 100: '#EFE4D3', 700: '#6B4F2A' },
        ok: '#2F7D4F',
        danger: '#B3261E',
        warn: '#A86A00',
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          '"SF Pro Display"',
          'Inter',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      borderRadius: {
        '4xl': '2rem',
      },
      boxShadow: {
        glass: 'inset 0 1px 0 rgba(255,255,255,0.75), 0 1px 2px rgba(28,28,30,0.04), 0 8px 28px rgba(28,28,30,0.07)',
        lift: '0 12px 40px rgba(28,28,30,0.14)',
        press: 'inset 0 1px 2px rgba(28,28,30,0.12)',
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
};

export default config;
