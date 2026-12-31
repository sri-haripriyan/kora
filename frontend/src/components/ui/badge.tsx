import * as React from 'react';
import { cn } from '@/lib/cn';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'accent';
}

const variantClasses: Record<NonNullable<BadgeProps['variant']>, string> = {
  default:
    'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  success:
    'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
  warning:
    'bg-amber-500/10 text-amber-400 border-amber-500/25',
  danger:
    'bg-rose-500/10 text-rose-400 border-rose-500/25',
  accent:
    'bg-[var(--accent-soft)] text-[var(--accent-secondary)] border-[var(--accent-primary)]/30',
};

export function Badge({
  className,
  variant = 'default',
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
