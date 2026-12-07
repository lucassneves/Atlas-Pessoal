import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  interactive?: boolean;
}

export function Card({ children, className, interactive = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'atlas-card p-5',
        interactive && 'transition-all hover:bg-[var(--bg-card-hover)] hover:shadow-md',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
