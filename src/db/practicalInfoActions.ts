import { z } from 'zod';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { PracticalInfo } from '@/types/models';

export const PRACTICAL_INFO_CATEGORIES = [
  'emergencia',
  'seguro',
  'tomada',
  'moeda',
  'gorjeta',
  'fuso',
  'saude',
  'conectividade',
  'outros',
] as const;

export type PracticalInfoCategory = (typeof PRACTICAL_INFO_CATEGORIES)[number];

export const PRACTICAL_INFO_CATEGORY_LABELS: Record<PracticalInfoCategory, string> = {
  emergencia: 'Emergência e polícia',
  seguro: 'Seguro viagem',
  tomada: 'Tomada e voltagem',
  moeda: 'Moeda e pagamentos',
  gorjeta: 'Gorjetas e costumes',
  fuso: 'Fuso horário',
  saude: 'Saúde e vacinas',
  conectividade: 'Chip / Wi-Fi / apps',
  outros: 'Outras orientações',
};

export const practicalInfoInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().min(1),
  categoria: z.enum(PRACTICAL_INFO_CATEGORIES),
  titulo: z.string().trim().min(1, 'Informe o título da informação prática.'),
  conteudo: z.string().trim().min(1, 'Informe o conteúdo.'),
  countryIso2: z.string().trim().max(2).optional(),
  fonte: z.string().trim().optional(),
  dataConsulta: z.string().trim().optional(),
});

export type SavePracticalInfoInput = z.infer<typeof practicalInfoInputSchema>;

export async function savePracticalInfo(
  rawInput: SavePracticalInfoInput,
  database: AtlasPessoalDB = db,
): Promise<PracticalInfo> {
  const parsed = practicalInfoInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const existing = parsed.id ? await database.practicalInfos.get(parsed.id) : undefined;

  const record: PracticalInfo = {
    id: existing?.id ?? `info-${crypto.randomUUID()}`,
    tripId: parsed.tripId,
    categoria: parsed.categoria,
    titulo: parsed.titulo,
    conteudo: parsed.conteudo,
    countryIso2: parsed.countryIso2 ? parsed.countryIso2.toUpperCase() : undefined,
    fonte: parsed.fonte || undefined,
    dataConsulta: parsed.dataConsulta || undefined,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await database.practicalInfos.put(record);
  return record;
}

export async function deletePracticalInfo(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<PracticalInfo | null> {
  const existing = await database.practicalInfos.get(id);
  if (!existing) return null;
  await database.practicalInfos.delete(id);
  return existing;
}

export async function restorePracticalInfo(
  snapshot: PracticalInfo,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.practicalInfos.put(snapshot);
}
