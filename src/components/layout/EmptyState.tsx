import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { CelestialDivider } from '@/components/layout/CelestialDivider';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <Card className="flex flex-col items-center justify-center py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--primary)]">
        {icon}
      </div>
      <h2 className="font-serif text-xl font-medium text-[var(--text-primary)]">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-[var(--text-muted)]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
      <CelestialDivider compact className="mt-4" />
    </Card>
  );
}
