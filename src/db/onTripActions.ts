import { db, type AtlasPessoalDB } from './database';
import type { Activity, ActivityStatus } from '@/types/models';

export async function setOnTripMode(
  mode: string,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.settings.update('singleton', {
    modoEmViagem: mode,
    updatedAt: new Date().toISOString(),
  });
}

export async function toggleActivityDone(
  activity: Pick<Activity, 'id' | 'situacao'>,
  database: AtlasPessoalDB = db,
): Promise<ActivityStatus> {
  const nextStatus: ActivityStatus =
    activity.situacao === 'realizada' ? 'planejada' : 'realizada';
  await database.activities.update(activity.id, {
    situacao: nextStatus,
    updatedAt: new Date().toISOString(),
  });
  return nextStatus;
}
