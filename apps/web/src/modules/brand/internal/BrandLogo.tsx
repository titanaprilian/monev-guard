import { cn } from '@/lib/utils';

export const APP_NAME = 'MonevGuard';

type BrandVariant = 'wordmark' | 'mark';

interface BrandLogoProps {
  variant: BrandVariant;
  className?: string;
  decorative?: boolean;
}

export function BrandLogo({
  variant,
  className,
  decorative = false,
}: BrandLogoProps) {
  const label = variant === 'wordmark' ? APP_NAME : `${APP_NAME} mark`;
  const isWordmark = variant === 'wordmark';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2',
        !isWordmark && 'aspect-square w-7',
        className
      )}
      {...(decorative
        ? { 'aria-hidden': true as const }
        : { role: 'img', 'aria-label': label })}
    >
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full bg-primary text-primary-fg shadow-primary mono font-bold',
          isWordmark ? 'h-9 w-9 shrink-0 text-xs' : 'h-full w-full text-[10px]'
        )}
      >
        MG
      </span>
      {isWordmark && (
        <span className="text-base font-bold tracking-tight text-fg">
          {APP_NAME}
        </span>
      )}
    </span>
  );
}
