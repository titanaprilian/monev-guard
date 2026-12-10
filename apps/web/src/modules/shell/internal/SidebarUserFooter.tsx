import { Link } from '@tanstack/react-router';
import { cn } from '@/lib/utils';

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

export function SidebarUserFooter({
  user,
  collapsed = false,
  onNavigate,
  linkClassName,
}: SidebarUserFooterProps) {
  const initials = getUserInitials(user);
  const displayName = user?.name ?? user?.email?.split('@')[0] ?? 'Account';
  const displayEmail = user?.email ?? '';

  return (
    <div className="p-3 border-t border-c">
      <Link
        to="/profile"
        onClick={onNavigate}
        aria-label={
          collapsed ? `${displayName} — Account & Sessions` : undefined
        }
        title="Account & Sessions"
        className={cn(
          'flex items-center gap-3 px-2 py-2 rounded hover-bg transition-colors',
          collapsed && 'justify-center px-0',
          linkClassName
        )}
      >
        <div
          aria-hidden="true"
          className="w-8 h-8 rounded bg-primary text-primary-fg flex items-center justify-center text-xs font-semibold mono shrink-0"
        >
          {initials}
        </div>
        {!collapsed && (
          <div className="leading-tight overflow-hidden">
            <div className="text-sm font-medium text-fg truncate">
              {displayName}
            </div>
            {displayEmail && (
              <div className="text-xs text-muted truncate">{displayEmail}</div>
            )}
          </div>
        )}
      </Link>
    </div>
  );
}
