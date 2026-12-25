import { cn } from '@/utils/cn';

interface CampusLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  inverted?: boolean;
  className?: string;
}

const iconSizes = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
};

/**
 * Original Smart Campus Utility Hub geometric brand mark
 * (modern campus arch + connected academic pillar nodes).
 */
export function CampusLogo({
  size = 'md',
  showText = true,
  inverted = false,
  className,
}: CampusLogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-3', className)}>
      <div
        className={cn(
          'flex shrink-0 items-center justify-center shadow-sm',
          iconSizes[size],
          inverted ? 'bg-white/15 text-white ring-1 ring-white/25' : 'bg-brand-600 text-white',
        )}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="h-[62%] w-[62%]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4 13L16 6L28 13L16 20L4 13Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M9 16.5V22.5C9 24.433 12.134 26 16 26C19.866 26 23 24.433 23 22.5V16.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="26" cy="20" r="2" fill="currentColor" />
        </svg>
      </div>

      {showText && (
        <div className="leading-tight">
          <p
            className={cn(
              'font-display font-bold tracking-tight',
              size === 'lg' ? 'text-lg' : 'text-sm',
              inverted ? 'text-white' : 'text-ink',
            )}
          >
            Smart Campus
          </p>
          <p
            className={cn(
              'text-[11px] font-medium',
              inverted ? 'text-purple-100/85' : 'text-ink-muted',
            )}
          >
            Utility Hub · CSBS
          </p>
        </div>
      )}
    </div>
  );
}
