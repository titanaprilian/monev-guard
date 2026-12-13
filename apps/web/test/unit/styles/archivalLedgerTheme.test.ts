import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import tailwindConfig from '../../../tailwind.config';

const webRoot = path.resolve(import.meta.dirname, '../../..');

describe('Archival Ledger theme foundation', () => {
  it('enables class-based dark mode in tailwind.config.ts', () => {
    expect(tailwindConfig.darkMode).toBe('class');
  });

  it('maps Archival Ledger semantic color tokens and typography in tailwind.config.ts', () => {
    const colors = tailwindConfig.theme?.extend?.colors as Record<
      string,
      unknown
    >;
    expect(colors).toBeDefined();
    expect(colors.bg).toBe('var(--bg)');
    expect(colors.sidebar).toBe('var(--sidebar)');
    expect(colors.card).toBe('var(--card)');
    expect(colors.panel).toBe('var(--panel)');
    expect(colors.fg).toBe('var(--fg)');
    expect(colors.muted).toBe('var(--muted)');
    expect(colors.hover).toBe('var(--hover)');
    expect(colors.active).toBe('var(--active)');
    expect(colors.success).toBe('var(--success)');
    expect(colors.warning).toBe('var(--warning)');
    expect(colors.error).toBe('var(--error)');
    expect(colors.info).toBe('var(--info)');

    const fontFamily = tailwindConfig.theme?.extend?.fontFamily as Record<
      string,
      string[] | undefined
    >;
    expect(fontFamily.sans?.[0]).toContain('Public Sans');
    expect(fontFamily.mono?.[0]).toContain('JetBrains Mono');
  });

  it('defines light and dark Archival Ledger CSS custom properties and removes legacy patterns', () => {
    const css = fs.readFileSync(path.join(webRoot, 'src/index.css'), 'utf8');

    // Light mode tokens
    expect(css).toContain('--bg: #f6f4ee');
    expect(css).toContain('--sidebar: #ece8de');
    expect(css).toContain('--card: #ffffff');
    expect(css).toContain('--panel: #faf8f4');
    expect(css).toContain('--fg: #1c1a17');
    expect(css).toContain('--muted: #5c564a');
    expect(css).toContain('--border: #d5cfc1');
    expect(css).toContain('--primary: #1e40af');
    expect(css).toContain('--primary-fg: #ffffff');
    expect(css).toContain('--hover: #e5e0d4');

    // Dark mode tokens
    expect(css).toContain('--bg: #151412');
    expect(css).toContain('--sidebar: #1c1a17');
    expect(css).toContain('--card: #1f1d1a');
    expect(css).toContain('--panel: #25221e');
    expect(css).toContain('--fg: #f5f2ea');
    expect(css).toContain('--muted: #b3ab9c');
    expect(css).toContain('--border: #332f28');
    expect(css).toContain('--primary: #60a5fa');
    expect(css).toContain('--primary-fg: #151412');
    expect(css).toContain('--hover: #2a2722');

    // Sidebar utility and browser surfaces
    expect(css).toContain('.bg-sidebar');
    expect(css).toContain('::selection');
    expect(css).toContain('caret-color');
    expect(css).toContain('Public Sans');
    expect(css).toContain('JetBrains Mono');

    // Removed decorative grid-pattern and one-sided active border
    expect(css).not.toContain('.grid-pattern');
    const activeBgMatch = css.match(/\.active-bg\s*\{[^}]*\}/);
    expect(activeBgMatch).not.toBeNull();
    expect(activeBgMatch?.[0]).not.toContain('border-left');
  });

  it('updates index.html title and loads Public Sans and JetBrains Mono', () => {
    const html = fs.readFileSync(path.join(webRoot, 'index.html'), 'utf8');
    expect(html).toContain('<title>MonevGuard</title>');
    expect(html).toContain('Public+Sans');
    expect(html).toContain('JetBrains+Mono');
    expect(html).not.toContain('Monorepo Starter');
  });
});
