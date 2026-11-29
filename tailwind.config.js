/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        page: v('page'),
        panel: v('panel'),
        raised: v('raised'),
        line: v('line'),
        fg: v('fg'),
        muted: v('muted'),
        faint: v('faint'),
        accent: v('accent'),
        up: v('up'),
        down: v('down'),
        warn: v('warn'),
        // Marketing site (refined brand palette)
        ink: v('ink'), // near-black text
        navy: v('navy'), // primary brand
        sky: v('sky'), // accent (fills on navy)
        link: v('link'), // accent for text on light (AA)
        mist: v('mist'), // off-white surface
        stone: v('stone'), // borders
        slate: v('slate'), // secondary text
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Source Serif 4"', 'Georgia', 'Cambria', 'serif'],
        mono: ['Inter', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        slideIn: { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
        fadeUp: { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      },
      maxWidth: { site: '76rem' },
      animation: {
        slideIn: 'slideIn .28s cubic-bezier(.2,.8,.2,1)',
        fadeUp: 'fadeUp .3s ease-out both',
      },
    },
  },
  plugins: [],
};
