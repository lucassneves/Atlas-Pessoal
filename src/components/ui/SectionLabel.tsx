import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface SectionLabelProps {
  children: ReactNode;
  className?: string;
}

export function SectionLabel({ children, className }: SectionLabelProps) {
  return <span className={cn('atlas-label-caps block', className)}>{children}</span>;
}
