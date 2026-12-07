import { z } from 'zod';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { BadgeVariant } from '@/components/ui/Badge';
import type { City, Country, ExchangeRateEntry, Wish } from '@/types/models';
import { convertMoneyToBRL } from '@/utils/currency';

export const WISH_PRIORITY_VALUES = ['alta', 'media', 'baixa'] as const;
export type WishPriority = (typeof WISH_PRIORITY_VALUES)[number];

export const WISH_PRIORITY_LABELS: Record<WishPriority, string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
};

export const WISH_PRIORITY_BADGE: Record<WishPriority, BadgeVariant> = {
  alta: 'alert',
  media: 'reserved',
  baixa: 'neutral',
};

const optionalHttpUrl = z
  .string()
  .trim()
  .optional()
  .refine(
    (val) => !val || /^https?:\/\/.+/i.test(val),
    'Informe uma URL válida iniciando com http:// ou https://.',
  );

export const wishInputSchema = z.object({
  id: z.string().optional(),
  countryIso2: z.string().trim().max(2).optional(),
  cityId: z.string().optional(),
  titulo: z.string().trim().min(1, 'Informe o nome do desejo ou destino.'),
  prioridade: z.enum(WISH_PRIORITY_VALUES).default('media'),
  motivo: z.string().trim().optional(),
  epoca: z.string().trim().optional(),
  custoEstimado: z
    .object({
      valor: z.number().nonnegative(),
      moeda: z.string().trim().min(3).max(3),
    })
    .optional(),
  link: optionalHttpUrl,
  syncCountryWish: z.boolean().default(true),
});

export type SaveWishInput = z.infer<typeof wishInputSchema>;

export async function saveWish(
  rawInput: SaveWishInput,
  database: AtlasPessoalDB = db,
): Promise<Wish> {
  const parsed = wishInputSchema.parse(rawInput);
  const now = new Date().toISOString();

  return database.transaction('rw', [database.wishes, database.countries], async () => {
    const existing = parsed.id ? await database.wishes.get(parsed.id) : undefined;
    const countryIso2 = parsed.countryIso2 ? parsed.countryIso2.toUpperCase() : undefined;

    const record: Wish = {
      id: existing?.id ?? `wish-${crypto.randomUUID()}`,
      countryIso2,
      cityId: parsed.cityId || undefined,
      titulo: parsed.titulo,
      prioridade: parsed.prioridade,
      motivo: parsed.motivo || undefined,
      epoca: parsed.epoca || undefined,
      custoEstimado:
        parsed.custoEstimado && parsed.custoEstimado.valor > 0
          ? {
              valor: Number(parsed.custoEstimado.valor.toFixed(2)),
              moeda: parsed.custoEstimado.moeda.toUpperCase(),
            }
          : undefined,
      link: parsed.link || undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await database.wishes.put(record);

    if (parsed.syncCountryWish && countryIso2) {
      const country = await database.countries.get(countryIso2);
      if (country && country.status === 'nao_visitado') {
        await database.countries.update(countryIso2, {
          status: 'desejo',
          updatedAt: now,
        });
      }
    }

    return record;
  });
}

export async function deleteWish(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<Wish | null> {
  const existing = await database.wishes.get(id);
  if (!existing) return null;
  await database.wishes.delete(id);
  return existing;
}

export async function restoreWish(
  snapshot: Wish,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.wishes.put(snapshot);
}

export interface WishComparisonRow {
  wish: Wish;
  countryName: string;
  continent: string;
  cityName?: string;
  estimatedBRL: number | null;
  visaSummary: string;
}

export function buildWishComparisonRows(
  wishes: Wish[],
  countries: Country[],
  cities: City[],
  rateCache?: Record<string, ExchangeRateEntry>,
): WishComparisonRow[] {
  const countryByIso2 = new Map(countries.map((c) => [c.iso2, c]));
  const cityById = new Map(cities.map((c) => [c.id, c]));

  return wishes.map((wish) => {
    const country = wish.countryIso2 ? countryByIso2.get(wish.countryIso2) : undefined;
    const city = wish.cityId ? cityById.get(wish.cityId) : undefined;
    const estimatedBRL = wish.custoEstimado
      ? convertMoneyToBRL(wish.custoEstimado, rateCache).valorBRL
      : null;

    let visaSummary = 'Não registrado';
    if (country) {
      if (country.iso2 === 'BR') visaSummary = 'Nacional';
      else if (country.visaBR) {
        visaSummary = country.visaBR.semVisto
          ? country.visaBR.soComRG
            ? 'Sem visto (aceita RG)'
            : `Sem visto (${country.visaBR.permanenciaDias ?? 90} dias)`
          : 'Exige visto / ETA';
      }
    }

    return {
      wish,
      countryName: country?.nome ?? 'País não definido',
      continent: country?.continente ?? '—',
      cityName: city?.nome,
      estimatedBRL,
      visaSummary,
    };
  });
}
