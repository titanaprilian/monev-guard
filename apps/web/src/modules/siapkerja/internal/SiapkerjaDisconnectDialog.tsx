import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SiapkerjaAlert } from './SiapkerjaAlert';

export interface SiapkerjaDisconnectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  username: string;
  isSubmitting: boolean;
  error: string | null;
  onConfirm: () => void;
}

export function SiapkerjaDisconnectDialog({
  open,
  onOpenChange,
  username,
  isSubmitting,
  error,
  onConfirm,
}: SiapkerjaDisconnectDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Disconnect SiapKerja Account</DialogTitle>
          <DialogDescription>
            This removes the linked SiapKerja record for{' '}
            <span className="mono text-fg">{username}</span> and deletes its
            encrypted credentials. You can reconnect at any time.
          </DialogDescription>
        </DialogHeader>

        {error && <SiapkerjaAlert message={error} />}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={onConfirm}
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? 'Disconnecting...' : 'Disconnect Account'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
