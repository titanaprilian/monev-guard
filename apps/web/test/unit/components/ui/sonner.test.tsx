import { Toaster } from '@/components/ui/sonner';
import { renderWithProviders, screen, act } from '../../../utils';
import { describe, expect, it } from 'vitest';
import { toast } from 'sonner';

describe('Sonner Toaster component', () => {
  it('renders Toaster component without crashing', () => {
    const { container } = renderWithProviders(<Toaster />);
    expect(container).toBeInTheDocument();
  });

  it('renders section container with passed props', () => {
    const { container } = renderWithProviders(<Toaster position="top-right" />);
    const section =
      container.querySelector('section') || document.querySelector('section');
    expect(section).toBeInTheDocument();
  });

  it('renders success toast with lucide icon, full semantic border, and title-over-description hierarchy', async () => {
    renderWithProviders(<Toaster />);
    act(() => {
      toast.success('Item created', {
        description: 'Workspace ledger entry saved',
      });
    });

    const titleElement = await screen.findByText('Item created');
    expect(titleElement).toBeInTheDocument();
    expect(titleElement.className).toContain('text-sm');
    expect(titleElement.className).toContain('font-medium');

    const descriptionElement = screen.getByText('Workspace ledger entry saved');
    expect(descriptionElement).toBeInTheDocument();
    expect(descriptionElement.className).toContain('text-xs');

    const toastCard =
      titleElement.closest('[data-sonner-toast]') || titleElement.closest('li');
    expect(toastCard).toHaveAttribute('data-type', 'success');
    expect(toastCard?.className).toContain('rounded-sheet');
    expect(toastCard?.className).toContain('shadow-sheet');
    expect(toastCard?.className).toContain('border-[var(--success)]');
    expect(toastCard?.className).not.toContain('border-l-[3px]');
    expect(toastCard?.className).not.toContain('#22c55e');

    const icon = toastCard?.querySelector('svg');
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveClass('lucide');
    expect(icon?.getAttribute('stroke')).toBe('currentColor');
  });

  it('renders error toast with lucide icon and full semantic border', async () => {
    renderWithProviders(<Toaster />);
    act(() => {
      toast.error('Authentication failed', {
        description: 'Invalid credentials',
      });
    });

    const titleElement = await screen.findByText('Authentication failed');
    expect(titleElement).toBeInTheDocument();
    expect(screen.getByText('Invalid credentials')).toBeInTheDocument();

    const toastCard =
      titleElement.closest('[data-sonner-toast]') || titleElement.closest('li');
    expect(toastCard).toHaveAttribute('data-type', 'error');
    expect(toastCard?.className).toContain('border-[var(--error)]');
    expect(toastCard?.className).not.toContain('#ef4444');

    const icon = toastCard?.querySelector('svg');
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveClass('lucide');
  });

  it('renders info toast with lucide icon and full semantic border', async () => {
    renderWithProviders(<Toaster />);
    act(() => {
      toast.info('Workspace synced', {
        description: 'All records are up to date',
      });
    });

    const titleElement = await screen.findByText('Workspace synced');
    expect(titleElement).toBeInTheDocument();
    expect(screen.getByText('All records are up to date')).toBeInTheDocument();

    const toastCard =
      titleElement.closest('[data-sonner-toast]') || titleElement.closest('li');
    expect(toastCard).toHaveAttribute('data-type', 'info');
    expect(toastCard?.className).toContain('border-[var(--info)]');
    expect(toastCard?.className).not.toContain('#818cf8');

    const icon = toastCard?.querySelector('svg');
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveClass('lucide');
  });

  it('renders warning toast with lucide icon and full semantic border', async () => {
    renderWithProviders(<Toaster />);
    act(() => {
      toast.warning('Session expiring', {
        description: 'Expires in 5 minutes',
      });
    });

    const titleElement = await screen.findByText('Session expiring');
    expect(titleElement).toBeInTheDocument();
    expect(screen.getByText('Expires in 5 minutes')).toBeInTheDocument();

    const toastCard =
      titleElement.closest('[data-sonner-toast]') || titleElement.closest('li');
    expect(toastCard).toHaveAttribute('data-type', 'warning');
    expect(toastCard?.className).toContain('border-[var(--warning)]');
    expect(toastCard?.className).not.toContain('#f59e0b');

    const icon = toastCard?.querySelector('svg');
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveClass('lucide');
  });
});
