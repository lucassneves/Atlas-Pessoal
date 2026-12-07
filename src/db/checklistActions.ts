import { DateTime } from 'luxon';
import { z } from 'zod';
import { CHECKLIST_TEMPLATES } from '@/config/checklistTemplates';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { BadgeVariant } from '@/components/ui/Badge';
import type { PackingItem, Task } from '@/types/models';

export const TASK_PRIORITY_LABELS: Record<Task['prioridade'], string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
};

export const TASK_PRIORITY_BADGE: Record<Task['prioridade'], BadgeVariant> = {
  alta: 'alert',
  media: 'reserved',
  baixa: 'neutral',
};

export const taskInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().optional(),
  titulo: z.string().trim().min(1, 'Informe o título da tarefa.'),
  prazo: z.string().trim().optional(),
  prioridade: z.enum(['baixa', 'media', 'alta']),
  feita: z.boolean().default(false),
});

export type SaveTaskInput = z.infer<typeof taskInputSchema>;

export async function saveTask(
  rawInput: SaveTaskInput,
  database: AtlasPessoalDB = db,
): Promise<Task> {
  const parsed = taskInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const existing = parsed.id ? await database.tasks.get(parsed.id) : undefined;

  const record: Task = {
    id: existing?.id ?? `task-${crypto.randomUUID()}`,
    tripId: parsed.tripId || undefined,
    titulo: parsed.titulo,
    prazo: parsed.prazo || undefined,
    prioridade: parsed.prioridade,
    feita: parsed.feita,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await database.tasks.put(record);
  return record;
}

export async function toggleTaskDone(
  id: string,
  feita: boolean,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.tasks.update(id, {
    feita,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteTask(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<Task | null> {
  const existing = await database.tasks.get(id);
  if (!existing) return null;
  await database.tasks.delete(id);
  return existing;
}

export async function restoreTask(
  snapshot: Task,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.tasks.put(snapshot);
}

export async function applyTaskTemplate(
  tripId: string,
  templateId: string,
  tripStartISO?: string,
  database: AtlasPessoalDB = db,
): Promise<number> {
  const template = CHECKLIST_TEMPLATES.find((t) => t.id === templateId);
  if (!template) return 0;

  const existing = await database.tasks.where('tripId').equals(tripId).toArray();
  const existingTitles = new Set(existing.map((t) => t.titulo.trim().toLocaleLowerCase('pt-BR')));
  const tripStart = tripStartISO
    ? DateTime.fromISO(tripStartISO, { zone: 'utc' }).startOf('day')
    : null;
  const now = new Date().toISOString();

  const toAdd: Task[] = [];
  for (const spec of template.tasks) {
    if (existingTitles.has(spec.titulo.trim().toLocaleLowerCase('pt-BR'))) continue;
    let prazo: string | undefined;
    if (tripStart?.isValid && typeof spec.diasAntes === 'number') {
      prazo = tripStart.minus({ days: spec.diasAntes }).toISODate() ?? undefined;
    }
    toAdd.push({
      id: `task-${crypto.randomUUID()}`,
      tripId,
      titulo: spec.titulo,
      prazo,
      prioridade: spec.prioridade,
      feita: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (toAdd.length > 0) {
    await database.tasks.bulkAdd(toAdd);
  }
  return toAdd.length;
}

export async function copyTasksFromTrip(
  targetTripId: string,
  sourceTripId: string,
  database: AtlasPessoalDB = db,
): Promise<number> {
  if (targetTripId === sourceTripId) return 0;
  const [sourceTasks, targetTasks] = await Promise.all([
    database.tasks.where('tripId').equals(sourceTripId).toArray(),
    database.tasks.where('tripId').equals(targetTripId).toArray(),
  ]);

  const targetTitles = new Set(targetTasks.map((t) => t.titulo.trim().toLocaleLowerCase('pt-BR')));
  const now = new Date().toISOString();
  const toAdd: Task[] = [];

  for (const src of sourceTasks) {
    if (targetTitles.has(src.titulo.trim().toLocaleLowerCase('pt-BR'))) continue;
    toAdd.push({
      id: `task-${crypto.randomUUID()}`,
      tripId: targetTripId,
      titulo: src.titulo,
      prioridade: src.prioridade,
      feita: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (toAdd.length > 0) {
    await database.tasks.bulkAdd(toAdd);
  }
  return toAdd.length;
}

export const packingItemInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().min(1),
  nome: z.string().trim().min(1, 'Informe o nome do item.'),
  categoria: z.string().trim().optional(),
  qtd: z.number().int().positive().optional(),
  ok: z.boolean().default(false),
});

export type SavePackingItemInput = z.infer<typeof packingItemInputSchema>;

export async function savePackingItem(
  rawInput: SavePackingItemInput,
  database: AtlasPessoalDB = db,
): Promise<PackingItem> {
  const parsed = packingItemInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const existing = parsed.id ? await database.packingItems.get(parsed.id) : undefined;

  const record: PackingItem = {
    id: existing?.id ?? `pack-${crypto.randomUUID()}`,
    tripId: parsed.tripId,
    nome: parsed.nome,
    categoria: parsed.categoria || 'Outros',
    qtd: parsed.qtd ?? 1,
    ok: parsed.ok,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await database.packingItems.put(record);
  return record;
}

export async function togglePackingItem(
  id: string,
  ok: boolean,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.packingItems.update(id, {
    ok,
    updatedAt: new Date().toISOString(),
  });
}

export async function deletePackingItem(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<PackingItem | null> {
  const existing = await database.packingItems.get(id);
  if (!existing) return null;
  await database.packingItems.delete(id);
  return existing;
}

export async function restorePackingItem(
  snapshot: PackingItem,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.packingItems.put(snapshot);
}

export async function applyPackingTemplate(
  tripId: string,
  templateId: string,
  database: AtlasPessoalDB = db,
): Promise<number> {
  const template = CHECKLIST_TEMPLATES.find((t) => t.id === templateId);
  if (!template) return 0;

  const existing = await database.packingItems.where('tripId').equals(tripId).toArray();
  const existingNames = new Set(existing.map((i) => i.nome.trim().toLocaleLowerCase('pt-BR')));
  const now = new Date().toISOString();

  const toAdd: PackingItem[] = [];
  for (const spec of template.packing) {
    if (existingNames.has(spec.nome.trim().toLocaleLowerCase('pt-BR'))) continue;
    toAdd.push({
      id: `pack-${crypto.randomUUID()}`,
      tripId,
      nome: spec.nome,
      categoria: spec.categoria,
      qtd: spec.qtd,
      ok: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (toAdd.length > 0) {
    await database.packingItems.bulkAdd(toAdd);
  }
  return toAdd.length;
}

export async function copyPackingFromTrip(
  targetTripId: string,
  sourceTripId: string,
  database: AtlasPessoalDB = db,
): Promise<number> {
  if (targetTripId === sourceTripId) return 0;
  const [sourceItems, targetItems] = await Promise.all([
    database.packingItems.where('tripId').equals(sourceTripId).toArray(),
    database.packingItems.where('tripId').equals(targetTripId).toArray(),
  ]);

  const targetNames = new Set(targetItems.map((i) => i.nome.trim().toLocaleLowerCase('pt-BR')));
  const now = new Date().toISOString();
  const toAdd: PackingItem[] = [];

  for (const src of sourceItems) {
    if (targetNames.has(src.nome.trim().toLocaleLowerCase('pt-BR'))) continue;
    toAdd.push({
      id: `pack-${crypto.randomUUID()}`,
      tripId: targetTripId,
      nome: src.nome,
      categoria: src.categoria ?? 'Outros',
      qtd: src.qtd ?? 1,
      ok: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (toAdd.length > 0) {
    await database.packingItems.bulkAdd(toAdd);
  }
  return toAdd.length;
}
