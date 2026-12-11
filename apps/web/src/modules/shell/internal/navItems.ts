import {
  BookMarked,
  CalendarDays,
  FileText,
  LayoutGrid,
  ShieldCheck,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { hasRole, type User, type UserRole } from '@repo/contracts';
import { cn } from '@/lib/utils';

export type NavRoute =
  | '/'
  | '/form'
  | '/profile'
  | '/users'
  | '/log-rotations'
  | '/guard'
  | '/attendances';

export interface NavItem {
  label: string;
  to: NavRoute;
  icon: LucideIcon;
  requiredRole?: UserRole;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Overview', to: '/', icon: LayoutGrid },
  { label: 'Form Pattern', to: '/form', icon: FileText },
  {
    label: 'User Management',
    to: '/users',
    icon: Users,
    requiredRole: 'admin',
  },
  {
    label: 'Log Rotation',
    to: '/log-rotations',
    icon: BookMarked,
    requiredRole: 'user',
  },
  {
    label: 'Auto-Absen & Guard',
    to: '/guard',
    icon: ShieldCheck,
    requiredRole: 'user',
  },
  {
    label: 'Attendance History',
    to: '/attendances',
    icon: CalendarDays,
    requiredRole: 'user',
  },
  { label: 'Account & Sessions', to: '/profile', icon: UserCog },
];

export function getVisibleNavItems(
  user: Pick<User, 'role'> | null | undefined
): readonly NavItem[] {
  return NAV_ITEMS.filter(
    (item) => !item.requiredRole || hasRole(user, item.requiredRole)
  );
}

export function isNavItemActive(pathname: string, to: NavRoute): boolean {
  if (to === '/') {
    return pathname === '/';
  }
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function getBreadcrumbLabel(pathname: string): string {
  const matched = NAV_ITEMS.find((item) => isNavItemActive(pathname, item.to));
  return matched ? matched.label : 'Not Found';
}

export function getNavItemClassName(active: boolean, extra?: string): string {
  return cn(
    'flex items-center gap-2.5 pl-3 pr-2 py-1.5 text-sm rounded transition-colors',
    active
      ? 'bg-primary text-primary-fg font-medium'
      : 'hover-bg text-muted hover:text-fg',
    extra
  );
}
