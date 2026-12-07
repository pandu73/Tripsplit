import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#070B14',
          900: '#0B1120',
          800: '#111827',
          700: '#1E293B',
        },
        brand: {
          indigo: '#4F46E5',
          electric: '#3B82F6',
          amber: '#F97316',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 4px 24px -4px rgba(0, 0, 0, 0.25)',
        glow: '0 0 24px -4px rgba(79, 70, 229, 0.35)',
      },
    },
  },
  plugins: [],
} satisfies Config;
