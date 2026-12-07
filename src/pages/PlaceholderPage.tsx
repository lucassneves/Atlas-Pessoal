import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/layout/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';

interface PlaceholderPageProps {
  title: string;
  subtitle: string;
  phase: string;
  icon: ReactNode;
}

export function PlaceholderPage({ title, subtitle, phase, icon }: PlaceholderPageProps) {
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />
      <EmptyState
        icon={icon}
        title={`${title} — planejado para a ${phase}`}
        description="A fundação de rotas, design system e banco IndexedDB já está pronta. Esta seção será implementada conforme o plano de fases."
        action={
          <Link to="/">
            <Button variant="secondary">Voltar à Visão geral</Button>
          </Link>
        }
      />
    </div>
  );
}
