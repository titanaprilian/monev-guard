import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it } from 'vitest';

describe('Dialog component', () => {
  it('renders open dialog with sheet corners, dialog shadow and high-contrast close focus ring', () => {
    renderWithProviders(
      <Dialog open>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm action</DialogTitle>
            <DialogDescription>This action cannot be undone.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveClass(
      'rounded-sheet',
      'shadow-dialog',
      'w-[calc(100%-2rem)]',
      'max-h-[85vh]',
      'overflow-y-auto'
    );
    expect(dialog).not.toHaveClass('rounded');
    expect(dialog).not.toHaveClass('sm:rounded-lg');

    const closeButton = screen.getByRole('button', { name: 'Close' });
    expect(closeButton).toHaveClass('h-11', 'w-11', 'sm:h-9', 'sm:w-9');
    expect(closeButton).toHaveClass('rounded-full');
    expect(closeButton).toHaveClass('focus-visible:ring-2');
    expect(closeButton).toHaveClass('focus-visible:ring-[var(--primary)]');
    expect(closeButton).toHaveClass('focus-visible:ring-offset-2');
    expect(closeButton).not.toHaveClass('ring-ring');
    expect(closeButton).not.toHaveClass('ring-offset-background');
  });
});
