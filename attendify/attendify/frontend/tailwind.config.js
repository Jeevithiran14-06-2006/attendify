export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 800: '#14306b', 900: '#0a1b45' },
        // Brand blue: change these values to re-theme the whole app
        blue: {
          50: '#eef4ff', 100: '#dbe7ff', 200: '#bdd3ff', 300: '#90b4ff', 400: '#5c8bfa',
          500: '#3366f0', 600: '#1f4fe0', 700: '#193ebb', 800: '#1a3796', 900: '#1b3277',
        },
      },
      fontFamily: { sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgb(16 40 100 / 0.05), 0 8px 24px -8px rgb(16 40 100 / 0.10)' },
    },
  },
  plugins: [],
};
