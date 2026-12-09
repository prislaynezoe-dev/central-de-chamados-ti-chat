/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        brand: { 50: '#ECFEFF', 100: '#CFFAFE', 300: '#67E8F9', 400: '#22D3EE', 600: '#0E7490', 700: '#155E75', 800: '#164E63' },
        fundo: '#F7F8FA',
        tinta: '#1F2937',
      },
      borderRadius: { xl: '12px', '2xl': '16px', '3xl': '20px' },
      boxShadow: {
        suave: '0 1px 3px rgba(15,23,42,0.06), 0 8px 24px rgba(15,23,42,0.05)',
      },
      keyframes: {
        surgir: { '0%': { opacity: '0', transform: 'translateY(6px)' }, '100%': { opacity: '1', transform: 'none' } },
        check: { '0%': { transform: 'scale(0.6)', opacity: '0' }, '60%': { transform: 'scale(1.1)', opacity: '1' }, '100%': { transform: 'scale(1)' } },
      },
      animation: { surgir: 'surgir 220ms ease-out', check: 'check 420ms ease-out' },
    },
  },
  plugins: [],
};
