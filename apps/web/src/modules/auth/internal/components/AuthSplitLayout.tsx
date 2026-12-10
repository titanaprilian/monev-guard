import type { ReactNode } from 'react';
import { Layers, Moon, Sun } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';

function BrandMark() {
  return (
    <div className="flex items-center gap-2">
      <div className="w-7 h-7 rounded border border-c bg-primary flex items-center justify-center shrink-0">
        <Layers
          size={14}
          strokeWidth={2}
          className="text-primary-fg"
          aria-hidden="true"
        />
      </div>
      <span className="font-semibold mono text-sm text-fg">
        Monorepo Starter
      </span>
    </div>
  );
}

export function AuthSplitLayout({ children }: { children: ReactNode }) {
  const theme = useUIStore((state) => state.theme);
  const toggleTheme = useUIStore((state) => state.toggleTheme);
  const isDark = theme === 'dark';
  const themeActionLabel = isDark
    ? 'Theme: dark. Switch to light mode'
    : 'Theme: light. Switch to dark mode';

  return (
    <div className="relative min-h-screen bg-[var(--bg)] text-fg">
      <button
        onClick={toggleTheme}
        type="button"
        aria-label={themeActionLabel}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="fixed top-4 right-4 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-c bg-card text-xs mono text-muted hover:text-fg hover-bg transition-colors cursor-pointer"
      >
        {isDark ? (
          <Moon size={14} strokeWidth={2} aria-hidden="true" />
        ) : (
          <Sun size={14} strokeWidth={2} aria-hidden="true" />
        )}
        <span>{isDark ? 'Dark' : 'Light'}</span>
      </button>

      <div className="min-h-screen flex flex-col md:flex-row">
        <aside className="hidden md:flex md:w-1/2 bg-panel border-r border-c flex-col justify-between p-10">
          <BrandMark />

          <div className="max-w-md space-y-3">
            <p className="text-xs mono uppercase tracking-wide text-muted">
              Workspace access
            </p>
            <p className="text-2xl font-semibold leading-snug text-fg">
              One workspace for shared contracts, UI primitives, and modular
              services.
            </p>
          </div>

          <p className="text-xs text-muted">
            Sign in or create an account to manage your workspace and active
            sessions.
          </p>
        </aside>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-sm">
            <div className="mb-8 md:hidden">
              <BrandMark />
            </div>

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
