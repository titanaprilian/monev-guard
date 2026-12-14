import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import tailwindConfig from '../../../tailwind.config';

const webRoot = path.resolve(import.meta.dirname, '../../..');
const srcRoot = path.join(webRoot, 'src');

function parseCssTokens(css: string, selector: string): Map<string, string> {
  const start = css.indexOf(selector);
  const end = css.indexOf('}', start);
  const block = css.slice(start, end);
  const tokens = new Map<string, string>();
  for (const match of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) {
    tokens.set(match[1]!, match[2]!.toLowerCase());
  }
  return tokens;
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) =>
    parseInt(hex.slice(offset, offset + 2), 16)
  );
  const linear = channels.map((value) => {
    const channel = value / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrastRatio(fg: string, bg: string): number {
  const first = luminance(fg);
  const second = luminance(bg);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function tintOver(fg: string, alpha: number, bg: string): string {
  const fgChannels = [1, 3, 5].map((offset) =>
    parseInt(fg.slice(offset, offset + 2), 16)
  );
  const bgChannels = [1, 3, 5].map((offset) =>
    parseInt(bg.slice(offset, offset + 2), 16)
  );
  return `#${fgChannels
    .map((channel, index) =>
      Math.round(alpha * channel + (1 - alpha) * bgChannels[index]!)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

function readSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...readSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
  }
  return files;
}

describe('Timecard & Ink Stamp theme foundation', () => {
  it('enables class-based dark mode in tailwind.config.ts', () => {
    expect(tailwindConfig.darkMode).toBe('class');
  });

  it('maps semantic color tokens, Hanken Grotesk, radii and shadow tokens in tailwind.config.ts', () => {
    const extend = tailwindConfig.theme?.extend as Record<string, unknown>;
    const colors = extend.colors as Record<string, unknown>;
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

    const fontFamily = extend.fontFamily as Record<
      string,
      string[] | undefined
    >;
    expect(fontFamily.sans?.[0]).toContain('Hanken Grotesk');
    expect(fontFamily.mono?.[0]).toContain('JetBrains Mono');

    const borderRadius = extend.borderRadius as Record<string, string>;
    expect(borderRadius.sheet).toBe('14px');
    expect(borderRadius.control).toBe('10px');

    const boxShadow = extend.boxShadow as Record<string, string>;
    expect(boxShadow.sheet).toBe('var(--shadow-sheet)');
    expect(boxShadow['sheet-hover']).toBe('var(--shadow-sheet-hover)');
    expect(boxShadow.primary).toBe('var(--shadow-primary)');
    expect(boxShadow.dialog).toBe('var(--shadow-dialog)');
  });

  it('defines light and dark Timecard tokens, sheet utilities and browser surfaces', () => {
    const css = fs.readFileSync(path.join(webRoot, 'src/index.css'), 'utf8');

    // Light mode tokens
    expect(css).toContain('--bg: #f2eee6');
    expect(css).toContain('--sidebar: #e9e3d7');
    expect(css).toContain('--card: #ffffff');
    expect(css).toContain('--panel: #faf8f4');
    expect(css).toContain('--border: #dfd8ca');
    expect(css).toContain('--fg: #1b1e1b');
    expect(css).toContain('--muted: #675f52');
    expect(css).toContain('--primary: #0855e0');
    expect(css).toContain('--primary-fg: #ffffff');
    expect(css).toContain('--brand-surface: #ffffff');
    expect(css).toContain('--success: #146148');
    expect(css).toContain('--warning: #9a4a08');
    expect(css).toContain('--error: #b92f22');
    expect(css).toContain('--info: #0855e0');
    expect(css).toContain('--hover: #ebe4d4');
    expect(css).toContain('--active: #e9e3d7');
    expect(css).toContain('--border-strong: #c6bba3');
    expect(css).toContain('--radius-sheet: 14px');
    expect(css).toContain('--radius-control: 10px');
    expect(css).toContain('--shadow-sheet:');
    expect(css).toContain('--shadow-sheet-hover:');
    expect(css).toContain('--shadow-primary:');
    expect(css).toContain('--shadow-dialog:');

    // Dark mode tokens
    expect(css).toContain('--bg: #141311');
    expect(css).toContain('--sidebar: #1a1815');
    expect(css).toContain('--card: #1e1c18');
    expect(css).toContain('--panel: #26231e');
    expect(css).toContain('--border: #353028');
    expect(css).toContain('--fg: #f5f2ea');
    expect(css).toContain('--muted: #b3ab9c');
    expect(css).toContain('--primary: #6ba6ff');
    expect(css).toContain('--primary-fg: #141311');
    expect(css).toContain('--success: #34d399');
    expect(css).toContain('--warning: #fbbf24');
    expect(css).toContain('--error: #f87171');
    expect(css).toContain('--info: #6ba6ff');
    expect(css).toContain('--hover: #2a2722');
    expect(css).toContain('--active: #2a2722');
    expect(css).toContain('--border-strong: #4a4436');

    // Sheet utilities
    expect(css).toContain('.sheet {');
    expect(css).toContain('background: var(--card)');
    expect(css).toContain('border-radius: var(--radius-sheet)');
    expect(css).toContain('box-shadow: var(--shadow-sheet)');
    expect(css).toContain('.sheet-lift {');
    expect(css).toContain(
      '@media (hover: hover) and (prefers-reduced-motion: no-preference)'
    );
    expect(css).toContain('.sheet-lift:hover');
    expect(css).toContain('transform: translateY(-2px)');
    expect(css).toContain('box-shadow: var(--shadow-sheet-hover)');

    // Browser surfaces and helpers
    expect(css).toContain('color-scheme: light');
    expect(css).toContain('color-scheme: dark');
    expect(css).toContain('::selection');
    expect(css).toContain('caret-color');
    expect(css).toContain(':focus-visible');
    expect(css).toContain('.mono');
    expect(css).toContain('.tabular-nums');
    expect(css).toContain("'Hanken Grotesk'");

    // Legacy absent
    expect(css).not.toContain('#1e40af');
    expect(css).not.toContain('#60a5fa');
    expect(css).not.toContain('#f6f4ee');
    expect(css).not.toContain('Public Sans');
    expect(css).not.toContain('.grid-pattern');
  });

  it('contains no hex colors in src ts/tsx files', () => {
    const files = readSourceFiles(srcRoot);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, file).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    }
  });

  it('loads Hanken Grotesk and JetBrains Mono in index.html with MonevGuard title and shield favicon', () => {
    const html = fs.readFileSync(path.join(webRoot, 'index.html'), 'utf8');
    expect(html).toContain('<title>MonevGuard</title>');
    expect(html).toContain('href="/monev-guard-mobile.png"');
    expect(html).toContain('Hanken+Grotesk');
    expect(html).toContain('wght@500;600;700;800');
    expect(html).toContain('JetBrains+Mono');
    expect(html).not.toContain('Public+Sans');
    expect(html).not.toContain('Monorepo Starter');
  });

  it('meets WCAG AA contrast for text tokens on every cardstock surface in both modes', () => {
    const css = fs.readFileSync(path.join(webRoot, 'src/index.css'), 'utf8');
    const modes: Array<[string, string]> = [
      [':root', ':root'],
      ['.dark', '.dark'],
    ];
    const surfaces = ['bg', 'card', 'panel', 'sidebar', 'hover'];
    const bodyText = ['fg', 'muted'];
    const accentText = ['primary', 'success', 'info'];
    for (const [modeName, selector] of modes) {
      const tokens = parseCssTokens(css, selector);
      for (const role of bodyText) {
        for (const surface of surfaces) {
          expect(
            contrastRatio(tokens.get(role)!, tokens.get(surface)!),
            `${modeName} ${role} on ${surface}`
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
      for (const role of accentText) {
        for (const surface of ['bg', 'card', 'panel', 'sidebar']) {
          expect(
            contrastRatio(tokens.get(role)!, tokens.get(surface)!),
            `${modeName} ${role} on ${surface}`
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
      for (const role of ['warning', 'error']) {
        for (const surface of ['bg', 'card', 'panel']) {
          expect(
            contrastRatio(tokens.get(role)!, tokens.get(surface)!),
            `${modeName} ${role} on ${surface}`
          ).toBeGreaterThanOrEqual(4.5);
        }
        for (const surface of ['card', 'panel']) {
          const tinted = tintOver(tokens.get(role)!, 0.1, tokens.get(surface)!);
          expect(
            contrastRatio(tokens.get(role)!, tinted),
            `${modeName} ${role} badge tint on ${surface}`
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(
        contrastRatio(tokens.get('primary-fg')!, tokens.get('primary')!),
        `${modeName} primary-fg on primary`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(tokens.get('primary-fg')!, tokens.get('error')!),
        `${modeName} primary-fg on error`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('respects prefers-reduced-motion with a global animation guard', () => {
    const css = fs.readFileSync(path.join(webRoot, 'src/index.css'), 'utf8');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('animation-duration: 0.01ms !important');
    expect(css).toContain('transition-duration: 0.01ms !important');
    expect(css).toContain('animation-iteration-count: 1 !important');
  });

  it('documents the shipped Timecard system in DESIGN.md and design.json sidecars', () => {
    const css = fs.readFileSync(path.join(webRoot, 'src/index.css'), 'utf8');
    const lightTokens = parseCssTokens(css, ':root');
    const design = fs.readFileSync(path.join(webRoot, 'DESIGN.md'), 'utf8');
    expect(design).toContain('Timecard & Ink Stamp');
    expect(design).toContain(lightTokens.get('warning'));
    expect(design).toContain(lightTokens.get('error'));
    expect(design).toContain('Attendance Calendar');
    expect(design).toContain('prefers-reduced-motion');
    for (const legacy of [
      'Monorepo Starter',
      'Archival Ledger',
      '#1e40af',
      '#60a5fa',
      'Public Sans',
      '#b45309',
      '#c93b2b',
    ]) {
      expect(design, legacy).not.toContain(legacy);
    }

    const sidecarPaths = [
      path.join(webRoot, '.impeccable/design.json'),
      path.resolve(webRoot, '../..', '.impeccable/design.json'),
    ];
    const sidecarTexts = sidecarPaths.map((sidecarPath) =>
      fs.readFileSync(sidecarPath, 'utf8')
    );
    expect(sidecarTexts[0]).toBe(sidecarTexts[1]);
    const sidecar = JSON.parse(sidecarTexts[0]!) as {
      title: string;
      narrative: { northStar: string };
      extensions: {
        colorMeta: Record<string, { canonical: string }>;
      };
    };
    expect(sidecar.title).toContain('MonevGuard');
    expect(sidecar.narrative.northStar).toContain('Timecard & Ink Stamp');
    expect(sidecar.extensions.colorMeta['signal-warning']!.canonical).toBe(
      lightTokens.get('warning')
    );
    expect(sidecar.extensions.colorMeta['signal-error']!.canonical).toBe(
      lightTokens.get('error')
    );
    expect(sidecar.extensions.colorMeta['ink-stamp']!.canonical).toBe(
      lightTokens.get('primary')
    );
    for (const legacy of [
      'Monorepo Starter',
      'Archival Ledger',
      '#1e40af',
      '#60a5fa',
      'Public Sans',
    ]) {
      expect(sidecarTexts[0], legacy).not.toContain(legacy);
    }
  });
});
