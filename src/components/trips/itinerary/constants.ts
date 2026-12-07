import type { ActivityStatus } from '@/types/models';

export const PERIOD_LABELS: Record<'manha' | 'tarde' | 'noite', string> = {
  manha: '~Manhã',
  tarde: '~Tarde',
  noite: '~Noite',
};

export const ACTIVITY_BADGE_VARIANT: Record<
  ActivityStatus,
  'planning' | 'reserved' | 'done' | 'cancelled' | 'neutral'
> = {
  planejada: 'planning',
  reservada: 'reserved',
  realizada: 'done',
  cancelada: 'cancelled',
  nao_realizada: 'neutral',
};
