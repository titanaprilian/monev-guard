import { useEffect, useState, type FormEvent } from 'react';
import type { ConnectSiapkerjaInput } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { SiapkerjaAlert } from './SiapkerjaAlert';

export interface SiapkerjaCredentialsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialUsername: string;
  isSubmitting: boolean;
  error: string | null;
  onSubmit: (input: ConnectSiapkerjaInput) => void;
}

export function SiapkerjaCredentialsDialog({
  open,
  onOpenChange,
  initialUsername,
  isSubmitting,
  error,
  onSubmit,
}: SiapkerjaCredentialsDialogProps) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (open) {
      setUsername(initialUsername);
      setPassword('');
    }
  }, [open, initialUsername]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({ username, password });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update Credentials</DialogTitle>
          <DialogDescription>
            Credentials are verified against Kemnaker SSO before the stored copy
            is replaced.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <SiapkerjaAlert message={error} />}

          <div className="space-y-1.5">
            <Label
              htmlFor="siapkerja-update-username"
              className="text-xs mono text-muted uppercase tracking-wide"
            >
              SiapKerja username or email
            </Label>
            <Input
              id="siapkerja-update-username"
              name="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="siapkerja-update-password"
              className="text-xs mono text-muted uppercase tracking-wide"
            >
              SiapKerja password
            </Label>
            <PasswordInput
              id="siapkerja-update-password"
              name="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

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
              type="submit"
              size="sm"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? 'Verifying...' : 'Save Credentials'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
