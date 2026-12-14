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
        'inline-flex items-center gap-2.5',
        !isWordmark && 'aspect-square w-7',
        className
      )}
      {...(decorative
        ? { 'aria-hidden': true as const }
        : { role: 'img', 'aria-label': label })}
    >
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-control border border-c bg-[var(--brand-surface)] shadow-sheet',
          isWordmark ? 'h-9 w-9 shrink-0 p-1' : 'h-full w-full p-0.5'
        )}
      >
        <img
          src="/monev-guard-mobile.png"
          alt=""
          aria-hidden="true"
          className="h-full w-full object-contain"
        />
      </span>
      {isWordmark && (
        <span className="text-base tracking-tight text-fg">
          <span className="font-bold">Monev</span>
          <span className="font-medium">Guard</span>
        </span>
      )}
    </span>
  );
}
