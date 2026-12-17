/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bone: '#FAF7F2',
        sand: '#F3ECE1',
        linen: '#FFF3E6',
        peach: '#FFD8B8',
        border: '#E5D9C5',
        espresso: '#2C241E',
        mocha: '#6B5B4A',
        brand: {
          DEFAULT: '#E85D04',
          light: '#F48C06',
        },
        olive: '#6B705C',
      },
      fontFamily: {
        display: ['"Fraunces"', 'serif'],
        body: ['"Outfit"', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px -12px rgba(44,36,30,0.25)',
        card: '0 2px 12px -4px rgba(44,36,30,0.15)',
      },
    },
  },
  plugins: [],
};
