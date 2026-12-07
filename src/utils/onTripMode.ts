import { DateTime } from 'luxon';
import type { Activity, Settings, Trip } from '@/types/models';

export const ACTIVITY_DONE_OR_SKIPPED_STATUSES = new Set<Activity['situacao']>([
  'realizada',
  'cancelada',
  'nao_realizada',
]);

export function resolveActiveOnTrip(
  trips: Trip[],
  settings?: Settings,
  todayISO: string = DateTime.local().toISODate() ?? new Date().toISOString().slice(0, 10),
): Trip | null {
  const mode = settings?.modoEmViagem ?? 'auto';
  if (mode === 'off') return null;

  if (mode !== 'auto' && mode !== 'on') {
    const manual = trips.find((t) => t.id === mode && t.status !== 'cancelada');
    if (manual) return manual;
  }

  const inRange = trips.find(
    (t) =>
      t.status !== 'cancelada' &&
      Boolean(t.inicio) &&
      Boolean(t.fim) &&
      todayISO >= t.inicio! &&
      todayISO <= t.fim!,
  );
  if (inRange) return inRange;

  const activeFlag = trips.find((t) => t.status === 'andamento');
  if (activeFlag) return activeFlag;

  if (mode === 'on') {
    const fallback = trips.find(
      (t) => t.status !== 'cancelada' && t.status !== 'concluida',
    );
    return fallback ?? null;
  }

  return null;
}

export function findNextUpcomingActivity(
  dayActivities: Activity[],
  nowHHmm: string = DateTime.local().toFormat('HH:mm'),
): Activity | null {
  const pending = dayActivities
    .filter((a) => !ACTIVITY_DONE_OR_SKIPPED_STATUSES.has(a.situacao))
    .sort((a, b) => {
      if (a.inicio && b.inicio) return a.inicio.localeCompare(b.inicio);
      if (a.inicio) return -1;
      if (b.inicio) return 1;
      return (a.ordem ?? 0) - (b.ordem ?? 0);
    });
  if (pending.length === 0) return null;

  const timedUpcoming = pending.find((a) => a.inicio && a.inicio >= nowHHmm);
  if (timedUpcoming) return timedUpcoming;

  const untimedPending = pending.find((a) => !a.inicio);
  return untimedPending ?? null;
}
