import type { ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import { BrandLogo } from '@/modules/brand';
import { useUIStore } from '@/store/uiStore';

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <BrandLogo
      variant={compact ? 'mark' : 'wordmark'}
      className={compact ? undefined : 'w-52'}
    />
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
        className="fixed top-4 right-4 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full motion-safe:active:translate-y-px border border-c bg-card shadow-sheet text-xs mono text-muted hover:text-fg hover-bg transition-colors cursor-pointer"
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
              Attendance & monitoring
            </p>
            <p className="text-2xl font-semibold leading-snug text-fg">
              Monitor attendance and manage daily operations.
            </p>
          </div>

          <div className="sheet sheet-lift max-w-md px-4 py-3 divide-y divide-[var(--border)]">
            <div className="py-2.5 first:pt-0">
              <p className="text-xs mono uppercase tracking-wide text-muted">
                AUTO-ABSEN GUARD
              </p>
              <p className="text-xs text-muted">
                Automatic sign-in guard, 17:00-23:00 WIB window.
              </p>
            </div>
            <div className="py-2.5">
              <p className="text-xs mono uppercase tracking-wide text-muted">
                LOG ROTATION QUEUE
              </p>
              <p className="text-xs text-muted">
                FIFO queue for 3-field logbook entries.
              </p>
            </div>
            <div className="py-2.5 last:pb-0">
              <p className="text-xs mono uppercase tracking-wide text-muted">
                ATTENDANCE HISTORY
              </p>
              <p className="text-xs text-muted">
                Daily attendance and Monev history.
              </p>
            </div>
          </div>

          <p className="text-xs text-muted">
            MonevGuard monitors automatic attendance and keeps your Monev
            history in one place.
          </p>
        </aside>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-sm">
            <div className="mb-8 md:hidden">
              <BrandMark compact />
              <p className="mt-3 text-xs mono uppercase tracking-wide text-muted">
                Automatic attendance, guarded daily.
              </p>
            </div>

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
