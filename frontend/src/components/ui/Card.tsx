import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ interactive = false, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)] transition-all duration-200',
        interactive && 'hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]',
        className,
      )}
      {...props}
    />
  );
}
