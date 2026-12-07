import { z } from 'zod';
import { db, type AtlasPessoalDB } from '@/db/database';
import type {
  Activity,
  City,
  Memory,
  Trip,
  TripDestination,
} from '@/types/models';

export const MEMORY_CATEGORIES = [
  'Momento',
  'Gastronomia',
  'Paisagem',
  'Pessoas',
  'Cultura',
  'Aventura',
  'Aprendizado',
  'Outro',
] as const;

const optionalPhotoUrl = z
  .string()
  .trim()
  .optional()
  .refine(
    (val) => !val || /^https?:\/\/.+/i.test(val),
    'Informe uma URL externa iniciando com http:// ou https:// (sem enviar arquivos ou imagens).',
  );

export const memoryInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().optional(),
  placeId: z.string().optional(),
  titulo: z.string().trim().min(1, 'Informe o título da memória.'),
  texto: z.string().trim().min(1, 'Escreva o relato da memória.'),
  data: z.string().trim().min(8, 'Informe a data da memória.'),
  categoria: z.string().trim().optional(),
  tags: z.array(z.string().trim().min(1)).default([]),
  favorita: z.boolean().default(false),
  linkFotos: optionalPhotoUrl,
});

export type SaveMemoryInput = z.infer<typeof memoryInputSchema>;

export async function saveMemory(
  rawInput: SaveMemoryInput,
  database: AtlasPessoalDB = db,
): Promise<Memory> {
  const parsed = memoryInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const existing = parsed.id ? await database.memories.get(parsed.id) : undefined;
  const cleanTags = Array.from(new Set(parsed.tags.map((t) => t.trim()).filter(Boolean)));

  const record: Memory = {
    id: existing?.id ?? `mem-${crypto.randomUUID()}`,
    tripId: parsed.tripId || undefined,
    placeId: parsed.placeId || undefined,
    titulo: parsed.titulo,
    texto: parsed.texto,
    data: parsed.data,
    categoria: parsed.categoria || undefined,
    tags: cleanTags,
    favorita: parsed.favorita,
    linkFotos: parsed.linkFotos || undefined,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await database.memories.put(record);
  return record;
}

export async function toggleMemoryFavorite(
  id: string,
  favorita: boolean,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.memories.update(id, {
    favorita,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteMemory(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<Memory | null> {
  const existing = await database.memories.get(id);
  if (!existing) return null;
  await database.memories.delete(id);
  return existing;
}

export async function restoreMemory(
  snapshot: Memory,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.memories.put(snapshot);
}

export const tripReviewSchema = z.object({
  avaliacaoEstrelas: z.number().int().min(1).max(5).optional(),
  avaliacaoTexto: z.string().trim().optional(),
  lugaresPreferidosIds: z.array(z.string()).optional(),
});

export type SaveTripReviewInput = z.infer<typeof tripReviewSchema>;

export async function saveTripReview(
  tripId: string,
  rawInput: SaveTripReviewInput,
  database: AtlasPessoalDB = db,
): Promise<void> {
  const parsed = tripReviewSchema.parse(rawInput);
  await database.trips.update(tripId, {
    avaliacaoEstrelas: parsed.avaliacaoEstrelas,
    avaliacaoTexto: parsed.avaliacaoTexto || undefined,
    lugaresPreferidosIds: parsed.lugaresPreferidosIds,
    updatedAt: new Date().toISOString(),
  });
}

export interface TimelineEntry {
  id: string;
  date: string;
  sortTime: string;
  kind: 'memory' | 'activity' | 'destination';
  title: string;
  subtitle: string;
  favorite?: boolean;
  linkFotos?: string;
}

export function buildTripTimeline(
  trip: Trip,
  destinations: TripDestination[],
  activities: Activity[],
  memories: Memory[],
  cities: City[],
): TimelineEntry[] {
  const cityById = new Map(cities.map((c) => [c.id, c.nome]));
  const entries: TimelineEntry[] = [];

  for (const dest of destinations) {
    if (!dest.inicio) continue;
    const cityName = cityById.get(dest.cityId) ?? dest.cityId;
    entries.push({
      id: `tl-dest-${dest.id}`,
      date: dest.inicio,
      sortTime: '00:00',
      kind: 'destination',
      title: `Chegada em ${cityName}`,
      subtitle: dest.nota || trip.nome,
    });
  }

  for (const act of activities) {
    if (!act.data || act.situacao === 'cancelada' || act.situacao === 'nao_realizada') continue;
    const cityName = act.cityId ? cityById.get(act.cityId) : undefined;
    entries.push({
      id: `tl-act-${act.id}`,
      date: act.data,
      sortTime: act.inicio || '12:00',
      kind: 'activity',
      title: act.titulo,
      subtitle: [act.situacao === 'realizada' ? 'Realizada' : 'No roteiro', cityName]
        .filter(Boolean)
        .join(' · '),
    });
  }

  for (const mem of memories) {
    entries.push({
      id: `tl-mem-${mem.id}`,
      date: mem.data,
      sortTime: '23:59',
      kind: 'memory',
      title: mem.titulo,
      subtitle: mem.texto,
      favorite: mem.favorita,
      linkFotos: mem.linkFotos,
    });
  }

  return entries.sort(
    (a, b) => a.date.localeCompare(b.date) || a.sortTime.localeCompare(b.sortTime),
  );
}
