/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#070B14',
        surface: '#0D1322',
        card: '#11182B',
        elevated: '#172038',
        border: '#1E2942',
        accent: {
          DEFAULT: '#6366F1',
          hover: '#818CF8',
          glow: '#4F46E5',
        },
        signal: {
          high: '#10B981',
          medium: '#F59E0B',
          low: '#64748B',
          danger: '#EF4444',
          info: '#38BDF8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(255,255,255,0.03) inset, 0 8px 24px -12px rgba(0,0,0,0.65)',
        glow: '0 0 24px -6px rgba(99, 102, 241, 0.35)',
      },
    },
  },
  plugins: [],
};
