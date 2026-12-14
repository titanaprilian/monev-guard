import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { Toaster as Sonner } from 'sonner';
import { useThemeStore } from '@/store/themeStore';

type ToasterProps = React.ComponentProps<typeof Sonner>;

const toastIcons = {
  success: (
    <CheckCircle2
      size={18}
      strokeWidth={2}
      className="shrink-0 mt-0.5 text-[var(--success)]"
    />
  ),
  error: (
    <XCircle
      size={18}
      strokeWidth={2}
      className="shrink-0 mt-0.5 text-[var(--error)]"
    />
  ),
  info: (
    <Info
      size={18}
      strokeWidth={2}
      className="shrink-0 mt-0.5 text-[var(--info)]"
    />
  ),
  warning: (
    <AlertTriangle
      size={18}
      strokeWidth={2}
      className="shrink-0 mt-0.5 text-[var(--warning)]"
    />
  ),
};

const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useThemeStore((state) => state.theme);

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      position="bottom-right"
      icons={toastIcons}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            'group toast w-[320px] bg-[var(--card)] text-[var(--fg)] border border-[var(--border)] rounded-sheet p-3.5 flex gap-2.5 items-start shadow-sheet',
          title: 'text-sm font-medium text-[var(--fg)]',
          description: 'text-xs mt-0.5 text-[var(--muted)]',
          success: 'group-[.toaster]:border-[var(--success)]',
          error: 'group-[.toaster]:border-[var(--error)]',
          info: 'group-[.toaster]:border-[var(--info)]',
          warning: 'group-[.toaster]:border-[var(--warning)]',
          closeButton:
            'text-[var(--muted)] hover:text-[var(--fg)] shrink-0 mt-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]',
          actionButton:
            'group-[.toast]:bg-[var(--primary)] group-[.toast]:text-[var(--primary-fg)] rounded-control',
          cancelButton:
            'group-[.toast]:bg-[var(--hover)] group-[.toast]:text-[var(--muted)] rounded-control',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
export default Toaster;
