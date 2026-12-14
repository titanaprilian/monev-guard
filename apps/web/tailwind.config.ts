import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        background: 'var(--bg)',
        sidebar: 'var(--sidebar)',
        card: 'var(--card)',
        panel: 'var(--panel)',
        fg: 'var(--fg)',
        muted: 'var(--muted)',
        'muted-foreground': 'var(--muted)',
        c: 'var(--border)',
        primary: {
          DEFAULT: 'var(--primary)',
          fg: 'var(--primary-fg)',
          foreground: 'var(--primary-fg)',
        },
        hover: 'var(--hover)',
        active: 'var(--active)',
        accent: 'var(--hover)',
        ring: 'var(--primary)',
        success: 'var(--success)',
        warning: 'var(--warning)',
        error: 'var(--error)',
        info: 'var(--info)',
      },
      borderRadius: {
        sheet: '14px',
        control: '10px',
      },
      boxShadow: {
        sheet: 'var(--shadow-sheet)',
        'sheet-hover': 'var(--shadow-sheet-hover)',
        primary: 'var(--shadow-primary)',
        dialog: 'var(--shadow-dialog)',
      },
      fontFamily: {
        sans: [
          'Hanken Grotesk',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
