/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Menlo', 'monospace'],
      },
      colors: {
        canvas: 'oklch(0.962 0.003 60 / <alpha-value>)',
        surface: 'oklch(0.997 0.001 60 / <alpha-value>)',
        sunken: 'oklch(0.979 0.002 60 / <alpha-value>)',
        line: 'oklch(0.918 0.004 60 / <alpha-value>)',
        'line-strong': 'oklch(0.86 0.005 60 / <alpha-value>)',
        ink: {
          DEFAULT: 'oklch(0.21 0.006 60 / <alpha-value>)',
          2: 'oklch(0.43 0.006 60 / <alpha-value>)',
          3: 'oklch(0.54 0.006 60 / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'oklch(0.655 0.195 41 / <alpha-value>)',
          soft: 'oklch(0.962 0.03 52 / <alpha-value>)',
          ink: 'oklch(0.52 0.165 38 / <alpha-value>)',
        },
        ok: { DEFAULT: 'oklch(0.52 0.13 152 / <alpha-value>)', soft: 'oklch(0.955 0.04 152 / <alpha-value>)' },
        warn: { DEFAULT: 'oklch(0.53 0.12 68 / <alpha-value>)', soft: 'oklch(0.962 0.05 85 / <alpha-value>)' },
        bad: { DEFAULT: 'oklch(0.54 0.18 27 / <alpha-value>)', soft: 'oklch(0.957 0.03 27 / <alpha-value>)' },
        info: { DEFAULT: 'oklch(0.5 0.14 268 / <alpha-value>)', soft: 'oklch(0.952 0.03 268 / <alpha-value>)' },
      },
      boxShadow: {
        xs: '0 1px 2px oklch(0.2 0.01 60 / 0.06)',
        pop: '0 1px 2px oklch(0.2 0.01 60 / 0.06), 0 16px 40px -12px oklch(0.2 0.01 60 / 0.22)',
      },
      transitionTimingFunction: {
        'out-quart': 'cubic-bezier(0.25, 1, 0.5, 1)',
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'fade-out': { from: { opacity: '1' }, to: { opacity: '0' } },
        rise: { from: { opacity: '0', transform: 'translateY(0.375rem)' }, to: { opacity: '1', transform: 'none' } },
        pop: { from: { opacity: '0', transform: 'translateY(0.625rem) scale(0.98)' }, to: { opacity: '1', transform: 'none' } },
        'pop-out': { from: { opacity: '1', transform: 'none' }, to: { opacity: '0', transform: 'translateY(0.375rem) scale(0.985)' } },
        menu: { from: { opacity: '0', transform: 'translateY(-0.25rem) scale(0.98)' }, to: { opacity: '1', transform: 'none' } },
        toast: { from: { opacity: '0', transform: 'translateX(1.125rem)' }, to: { opacity: '1', transform: 'none' } },
        'toast-out': { from: { opacity: '1', transform: 'none' }, to: { opacity: '0', transform: 'translateX(1.125rem)' } },
        flash: { from: { backgroundColor: 'oklch(0.94 0.06 55)' }, to: { backgroundColor: 'transparent' } },
        grow: { from: { transform: 'scaleX(0)' } },
        spin: { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        'fade-in': 'fade-in 180ms cubic-bezier(0.25,1,0.5,1)',
        'fade-out': 'fade-out 150ms ease-in forwards',
        rise: 'rise 260ms cubic-bezier(0.16,1,0.3,1)',
        pop: 'pop 280ms cubic-bezier(0.16,1,0.3,1)',
        'pop-out': 'pop-out 150ms ease-in forwards',
        menu: 'menu 160ms cubic-bezier(0.16,1,0.3,1)',
        toast: 'toast 320ms cubic-bezier(0.16,1,0.3,1)',
        'toast-out': 'toast-out 200ms ease-in forwards',
        flash: 'flash 1800ms cubic-bezier(0.25,1,0.5,1)',
        grow: 'grow 700ms cubic-bezier(0.16,1,0.3,1)',
        spin: 'spin 700ms linear infinite',
      },
    },
  },
  plugins: [],
};
