/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['Onest', 'system-ui', 'sans-serif'] },
      colors: {
        brand: { 50: '#EEF3FF', 100: '#DCE6FE', 300: '#93B2FA', 400: '#6A95F7', 600: '#1D4ED8', 700: '#1A40B0', 800: '#0A2A66' },
        marinho: '#0A2A66',
        ciano: { 50: '#ECFEFF', 400: '#22D3EE', 500: '#06B6D4', 600: '#0891B2' },
        fundo: '#F3F5F9',
        tinta: '#0B1736',
        linha: '#E2E7F0',
      },
      borderRadius: { xl: '10px', '2xl': '14px', '3xl': '18px' },
      boxShadow: {
        suave: '0 1px 2px rgba(10,42,102,0.06), 0 4px 16px -4px rgba(10,42,102,0.08)',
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
