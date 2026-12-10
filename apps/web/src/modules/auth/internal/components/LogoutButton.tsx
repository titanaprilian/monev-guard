import React, { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '../store';

export interface LogoutButtonProps {
  className?: string;
  onLogoutSuccess?: () => void;
}

export const LogoutButton: React.FC<LogoutButtonProps> = ({
  className,
  onLogoutSuccess,
}) => {
  const logout = useAuthStore((state) => state.logout);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      if (onLogoutSuccess) {
        onLogoutSuccess();
      } else {
        navigate({ to: '/login' });
      }
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isLoggingOut}
      aria-busy={isLoggingOut}
      onClick={handleLogout}
      className={className}
    >
      <LogOut className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
      <span>{isLoggingOut ? 'Logging out...' : 'Logout'}</span>
    </Button>
  );
};
