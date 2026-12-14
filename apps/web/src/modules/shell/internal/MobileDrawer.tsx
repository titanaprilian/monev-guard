import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Link, useRouterState } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { APP_NAME, BrandLogo } from '@/modules/brand';
import type { User } from '@repo/contracts';
import { SidebarUserFooter } from './SidebarUserFooter';
import {
  getNavItemClassName,
  getVisibleNavItems,
  isNavItemActive,
} from './navItems';

export interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
}

export function MobileDrawer({ isOpen, onClose, user }: MobileDrawerProps) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  return (
    <DialogPrimitive.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-testid="mobile-overlay"
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
        />

        <DialogPrimitive.Content
          data-testid="mobile-sidebar"
          className="fixed inset-y-0 left-0 z-40 w-64 bg-sidebar border-r border-c shadow-dialog flex flex-col md:hidden focus:outline-none"
        >
          <div className="h-14 flex items-center gap-2 px-4 border-b border-c">
            <BrandLogo variant="mark" decorative />
            <DialogPrimitive.Title className="font-semibold text-sm mono text-fg">
              {APP_NAME}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Primary navigation
            </DialogPrimitive.Description>
            <DialogPrimitive.Close asChild>
              <button
                type="button"
                aria-label="Close menu"
                className="ml-auto inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mr-2 rounded-full motion-safe:active:translate-y-px text-muted hover:text-fg hover-bg transition-colors cursor-pointer"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </DialogPrimitive.Close>
          </div>

          <nav
            aria-label="Mobile navigation"
            className="flex-1 px-2 py-3 space-y-1"
          >
            {getVisibleNavItems(user).map(({ label, to, icon: Icon }) => {
              const active = isNavItemActive(pathname, to);

              return (
                <Link
                  key={to}
                  to={to}
                  onClick={onClose}
                  aria-current={active ? 'page' : undefined}
                  className={getNavItemClassName(active, 'min-h-[44px]')}
                >
                  <Icon size={15} strokeWidth={2} className="shrink-0" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <SidebarUserFooter
            user={user}
            onNavigate={onClose}
            linkClassName="min-h-[44px]"
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
