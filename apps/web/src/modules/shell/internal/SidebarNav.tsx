import { Link, useRouterState } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import type { User } from '@repo/contracts';
import { BrandLogo } from '@/modules/brand';
import { cn } from '@/lib/utils';
import { SidebarUserFooter } from './SidebarUserFooter';
import {
  getNavItemClassName,
  getVisibleNavItems,
  isNavItemActive,
} from './navItems';

export interface SidebarNavProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  user: User | null;
}

export function SidebarNav({
  collapsed,
  onToggleCollapse,
  user,
}: SidebarNavProps) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <aside
      className={cn(
        'hidden md:flex flex-col bg-sidebar border-r border-c shrink-0 transition-all duration-200 ease-in-out',
        collapsed ? 'w-20' : 'w-60'
      )}
    >
      <div
        className={cn(
          'flex border-b border-c',
          collapsed
            ? 'h-20 flex-col items-center justify-center gap-1 px-1'
            : 'h-14 items-center gap-2 px-4'
        )}
      >
        <BrandLogo
          variant={collapsed ? 'mark' : 'wordmark'}
          className={collapsed ? 'h-9 w-9 shrink-0' : undefined}
        />
        <button
          onClick={onToggleCollapse}
          type="button"
          aria-expanded={!collapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted hover:text-fg hover-bg transition-colors cursor-pointer',
            !collapsed && 'ml-auto'
          )}
        >
          <ChevronLeft
            size={14}
            strokeWidth={2}
            className={cn(
              'transition-transform duration-200',
              collapsed && 'rotate-180'
            )}
          />
        </button>
      </div>

      {!collapsed && (
        <div className="px-4 py-2 text-xs mono text-muted border-b border-c">
          workspace / <span className="text-fg">default</span>
        </div>
      )}

      <nav
        aria-label="Primary navigation"
        className="flex-1 px-2 py-3 space-y-1"
      >
        {getVisibleNavItems(user).map(({ label, to, icon: Icon }) => {
          const active = isNavItemActive(pathname, to);

          return (
            <Link
              key={to}
              to={to}
              aria-label={label}
              title={label}
              aria-current={active ? 'page' : undefined}
              className={getNavItemClassName(
                active,
                collapsed ? 'justify-center px-2' : undefined
              )}
            >
              <Icon size={15} strokeWidth={2} className="shrink-0" />
              {!collapsed && <span>{label}</span>}
            </Link>
          );
        })}
      </nav>

      <SidebarUserFooter user={user} collapsed={collapsed} />
    </aside>
  );
}
