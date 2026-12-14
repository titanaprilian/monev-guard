import { useRouterState } from '@tanstack/react-router';
import { Menu, Moon, Sun } from 'lucide-react';
import type { Theme } from '@/store/uiStore';
import { APP_NAME } from '@/modules/brand';
import { getBreadcrumbLabel } from './navItems';

export interface TopBarProps {
  onOpenMobile: () => void;
  theme: Theme;
  onToggleTheme: () => void;
}

export function TopBar({ onOpenMobile, theme, onToggleTheme }: TopBarProps) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const breadcrumb = getBreadcrumbLabel(pathname);
  const isDark = theme === 'dark';
  const themeActionLabel = isDark
    ? 'Theme: dark. Switch to light mode'
    : 'Theme: light. Switch to dark mode';

  return (
    <header className="h-14 border-b border-c bg-card shadow-sheet flex items-center gap-3 px-4 sticky top-0 z-20">
      <button
        onClick={onOpenMobile}
        type="button"
        aria-label="Open menu"
        className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] -ml-2 rounded-full motion-safe:active:translate-y-px text-muted hover:text-fg hover-bg transition-colors cursor-pointer"
      >
        <Menu size={18} strokeWidth={2} aria-hidden="true" />
      </button>

      <nav aria-label="Breadcrumb" className="text-xs mono text-muted truncate">
        {APP_NAME} / <span className="text-fg font-medium">{breadcrumb}</span>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <button
          onClick={onToggleTheme}
          type="button"
          aria-label={themeActionLabel}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full motion-safe:active:translate-y-px border border-c text-xs mono text-muted hover:text-fg hover-bg transition-colors cursor-pointer"
        >
          {isDark ? (
            <Moon size={14} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Sun size={14} strokeWidth={2} aria-hidden="true" />
          )}
          <span>{isDark ? 'Dark' : 'Light'}</span>
        </button>
      </div>
    </header>
  );
}
