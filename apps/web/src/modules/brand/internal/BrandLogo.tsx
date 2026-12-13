import { cn } from '@/lib/utils';
import { useThemeStore } from '@/store/themeStore';

export const APP_NAME = 'MonevGuard';

type BrandVariant = 'wordmark' | 'mark';

interface BrandLogoProps {
  variant: BrandVariant;
  className?: string;
  decorative?: boolean;
}

const wordmarkSources = {
  light: '/monev-guard-logo-light.png',
  dark: '/monev-guard-logo-dark.png',
} as const;

export function BrandLogo({
  variant,
  className,
  decorative = false,
}: BrandLogoProps) {
  const theme = useThemeStore((state) => state.theme);
  const source =
    variant === 'wordmark' ? wordmarkSources[theme] : '/monev-guard-mobile.png';
  const alt = decorative
    ? ''
    : variant === 'wordmark'
      ? APP_NAME
      : `${APP_NAME} mark`;

  return (
    <span
      className={cn(
        'inline-flex overflow-hidden',
        variant === 'wordmark' ? 'aspect-[4/1] w-40' : 'aspect-square w-7',
        className
      )}
    >
      <img src={source} alt={alt} className="h-full w-full object-cover" />
    </span>
  );
}
