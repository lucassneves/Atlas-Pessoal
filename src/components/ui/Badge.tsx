import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeVariant =
  | 'planning'
  | 'idea'
  | 'reserved'
  | 'ongoing'
  | 'done'
  | 'cancelled'
  | 'alert'
  | 'neutral';

interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}

const BADGE_STYLES: Record<BadgeVariant, string> = {
  planning: 'bg-[var(--chip-planning-bg)] text-[var(--chip-planning-fg)]',
  idea: 'bg-[var(--chip-idea-bg)] text-[var(--chip-idea-fg)]',
  reserved: 'bg-[var(--chip-reserved-bg)] text-[var(--chip-reserved-fg)]',
  ongoing: 'bg-[var(--chip-ongoing-bg)] text-[var(--chip-ongoing-fg)]',
  done: 'bg-[var(--chip-done-bg)] text-[var(--chip-done-fg)]',
  cancelled: 'bg-[var(--chip-cancelled-bg)] text-[var(--chip-cancelled-fg)]',
  alert: 'bg-[var(--chip-alert-bg)] text-[var(--chip-alert-fg)]',
  neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
};

export function Badge({ variant = 'neutral', className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        BADGE_STYLES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
