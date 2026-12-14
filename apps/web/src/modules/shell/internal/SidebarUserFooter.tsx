import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { ChevronsUpDown, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/modules/auth';

export interface SidebarUserFooterProps {
  user: { name?: string | null; email?: string | null } | null;
  collapsed?: boolean;
  onNavigate?: () => void;
  linkClassName?: string;
}

function initialsFromParts(parts: string[], fallbackSource: string): string {
  const first = parts[0]?.[0];
  const last = parts[parts.length - 1]?.[0];
  if (parts.length >= 2 && first && last) {
    return `${first}${last}`.toUpperCase();
  }
  return fallbackSource.slice(0, 2).toUpperCase();
}

function getUserInitials(
  user: { name?: string | null; email?: string | null } | null
): string {
  const trimmedName = user?.name?.trim();
  if (trimmedName) {
    return initialsFromParts(trimmedName.split(/\s+/), trimmedName);
  }

  const localEmail = user?.email?.trim().split('@')[0];
  if (localEmail) {
    const emailParts = localEmail.split(/[._-]+/).filter(Boolean);
    return initialsFromParts(emailParts, localEmail);
  }

  return 'U';
}

function useDismissPopover(
  isOpen: boolean,
  containerRef: RefObject<HTMLDivElement | null>,
  triggerRef: RefObject<HTMLButtonElement | null>,
  onClose: () => void
) {
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, containerRef, triggerRef, onClose]);
}

function UserFooterPopover({
  id,
  collapsed,
  displayName,
  displayEmail,
  isLoggingOut,
  onSignOut,
}: {
  id: string;
  collapsed: boolean;
  displayName: string;
  displayEmail: string;
  isLoggingOut: boolean;
  onSignOut: () => void;
}) {
  return (
    <div
      id={id}
      role="dialog"
      aria-label="Account menu"
      className={cn(
        'absolute z-50 sheet shadow-dialog',
        collapsed
          ? 'bottom-3 left-full ml-2 w-60'
          : 'bottom-full left-3 right-3 mb-2'
      )}
    >
      <div className="px-3 py-2.5 border-b border-c leading-tight">
        <div className="text-sm font-medium text-fg truncate">
          {displayName}
        </div>
        {displayEmail && (
          <div className="text-xs text-muted truncate mt-0.5">
            {displayEmail}
          </div>
        )}
      </div>
      <div className="p-1.5">
        <button
          type="button"
          disabled={isLoggingOut}
          aria-busy={isLoggingOut}
          onClick={onSignOut}
          className="w-full flex items-center gap-2 px-2.5 py-2 min-h-[36px] rounded-control text-xs font-medium text-fg hover-bg transition-colors cursor-pointer disabled:opacity-50"
        >
          <LogOut
            size={14}
            strokeWidth={2}
            className="text-muted shrink-0"
            aria-hidden="true"
          />
          <span>{isLoggingOut ? 'Signing out...' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  );
}

function getUserDisplayInfo(
  user: { name?: string | null; email?: string | null } | null
) {
  return {
    initials: getUserInitials(user),
    displayName: user?.name ?? user?.email?.split('@')[0] ?? 'Account',
    displayEmail: user?.email ?? '',
  };
}

function UserFooterTriggerContent({
  initials,
  displayName,
  displayEmail,
  collapsed,
}: {
  initials: string;
  displayName: string;
  displayEmail: string;
  collapsed: boolean;
}) {
  return (
    <>
      <div
        aria-hidden="true"
        className="w-8 h-8 rounded-full bg-primary text-primary-fg flex items-center justify-center text-xs font-semibold mono shrink-0"
      >
        {initials}
      </div>
      {!collapsed && (
        <>
          <div className="leading-tight overflow-hidden flex-1 min-w-0">
            <div className="text-sm font-medium text-fg truncate">
              {displayName}
            </div>
            {displayEmail && (
              <div className="text-xs text-muted truncate">{displayEmail}</div>
            )}
          </div>
          <ChevronsUpDown
            size={14}
            strokeWidth={2}
            className="text-muted shrink-0"
            aria-hidden="true"
          />
        </>
      )}
    </>
  );
}

export function SidebarUserFooter({
  user,
  collapsed = false,
  onNavigate,
  linkClassName,
}: SidebarUserFooterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { logout } = useAuth();
  const navigate = useNavigate();
  const popoverId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const { initials, displayName, displayEmail } = getUserDisplayInfo(user);

  useDismissPopover(isOpen, containerRef, triggerRef, () => setIsOpen(false));

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      setIsOpen(false);
      onNavigate?.();
      navigate({ to: '/login' });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div ref={containerRef} className="relative p-3 border-t border-c">
      {isOpen && (
        <UserFooterPopover
          id={popoverId}
          collapsed={collapsed}
          displayName={displayName}
          displayEmail={displayEmail}
          isLoggingOut={isLoggingOut}
          onSignOut={() => void handleSignOut()}
        />
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={isOpen ? popoverId : undefined}
        aria-label={collapsed ? `${displayName} — Account menu` : undefined}
        title={collapsed ? displayName : 'Account menu'}
        className={cn(
          'w-full text-left flex items-center gap-3 px-2 py-2 rounded-full hover-bg transition-colors cursor-pointer',
          collapsed && 'justify-center px-0',
          linkClassName
        )}
      >
        <UserFooterTriggerContent
          initials={initials}
          displayName={displayName}
          displayEmail={displayEmail}
          collapsed={collapsed}
        />
      </button>
    </div>
  );
}
