import { z } from 'zod';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { City, CountryStatus, VisaRule, Wish } from '@/types/models';

export const COUNTRY_STATUS_ORDER: CountryStatus[] = [
  'nao_visitado',
  'desejo',
  'visitado',
  'explorado',
];

export const COUNTRY_STATUS_META: Record<
  CountryStatus,
  {
    label: string;
    shortLabel: string;
    toastSuffix: string;
  }
> = {
  nao_visitado: {
    label: 'Não visitado',
    shortLabel: 'Não visitado',
    toastSuffix: 'não visitado',
  },
  desejo: {
    label: 'Na lista de desejos',
    shortLabel: 'Desejo',
    toastSuffix: 'na lista de desejos',
  },
  visitado: {
    label: 'Visitado',
    shortLabel: 'Visitado',
    toastSuffix: 'visitado',
  },
  explorado: {
    label: 'Explorado profundamente',
    shortLabel: 'Explorado',
    toastSuffix: 'explorado profundamente',
  },
};

const countryStatusSchema = z.enum(['nao_visitado', 'desejo', 'visitado', 'explorado']);

export const cityInputSchema = z.object({
  countryIso2: z.string().min(2).max(2),
  subdivisionId: z.string().optional(),
  nome: z.string().trim().min(1, 'Informe o nome da cidade ou região.'),
  tipo: z.string().trim().min(1).default('Cidade'),
  status: countryStatusSchema.default('visitado'),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  descricao: z.string().trim().optional(),
});

export type CreateCityInput = z.infer<typeof cityInputSchema>;

export const visaRuleSchema = z.object({
  countryIso2: z.string().min(2).max(2),
  semVisto: z.boolean(),
  soComRG: z.boolean().optional(),
  requisitos: z.array(z.string().trim().min(1)),
  permanenciaDias: z.number().int().positive().max(3650).optional(),
  fonte: z.string().trim().optional(),
  conferidoEm: z.string().trim().optional(),
  observacoes: z.string().trim().optional(),
});

export const wishInputSchema = z.object({
  countryIso2: z.string().min(2).max(2),
  cityId: z.string().optional(),
  titulo: z.string().trim().min(1, 'Informe o nome do desejo ou destino.'),
  prioridade: z.enum(['alta', 'media', 'baixa']).default('media'),
  motivo: z.string().trim().optional(),
  epoca: z.string().trim().optional(),
});

export type CreateWishInput = z.infer<typeof wishInputSchema>;

export async function updateCountryStatus(
  iso2: string,
  nextStatus: CountryStatus,
  database: AtlasPessoalDB = db,
): Promise<{ previousStatus: CountryStatus; countryName: string } | null> {
  const existing = await database.countries.get(iso2);
  if (!existing) return null;

  await database.countries.update(iso2, {
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });

  return {
    previousStatus: existing.status,
    countryName: existing.nome,
  };
}

export async function updateSubdivisionStatus(
  id: string,
  nextStatus: CountryStatus,
  database: AtlasPessoalDB = db,
): Promise<{ previousStatus: CountryStatus; subdivisionName: string } | null> {
  const existing = await database.subdivisions.get(id);
  if (!existing) return null;

  await database.subdivisions.update(id, {
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });

  return {
    previousStatus: existing.status,
    subdivisionName: existing.nome,
  };
}

export async function updateCityStatus(
  id: string,
  nextStatus: CountryStatus,
  database: AtlasPessoalDB = db,
): Promise<{ previousStatus: CountryStatus; cityName: string } | null> {
  const existing = await database.cities.get(id);
  if (!existing) return null;

  await database.cities.update(id, {
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });

  return {
    previousStatus: existing.status,
    cityName: existing.nome,
  };
}

export async function promoteCitiesToVisited(
  cityIds: string[],
  database: AtlasPessoalDB = db,
  now = new Date().toISOString(),
): Promise<number> {
  const uniqueIds = Array.from(new Set(cityIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;

  return database.transaction('rw', [database.cities], async () => {
    const cities = await database.cities.bulkGet(uniqueIds);
    const toPromote = cities.filter(
      (city): city is City =>
        Boolean(city) && (city!.status === 'nao_visitado' || city!.status === 'desejo'),
    );
    if (toPromote.length === 0) return 0;

    await Promise.all(
      toPromote.map((city) =>
        database.cities.update(city.id, {
          status: 'visitado',
          updatedAt: now,
        }),
      ),
    );
    return toPromote.length;
  });
}

export async function syncVisitedCitiesFromCompletedTripsAndPlaces(
  database: AtlasPessoalDB = db,
): Promise<number> {
  const [trips, destinations, places] = await Promise.all([
    database.trips.toArray(),
    database.tripDestinations.toArray(),
    database.places.toArray(),
  ]);

  const completedTripIds = new Set(
    trips.filter((t) => t.status === 'concluida').map((t) => t.id),
  );
  const cityIds: string[] = [];

  for (const dest of destinations) {
    if (completedTripIds.has(dest.tripId)) {
      cityIds.push(dest.cityId);
    }
  }
  for (const place of places) {
    if (!place.isCasa && place.situacao === 'visitado' && place.cityId) {
      cityIds.push(place.cityId);
    }
  }

  return promoteCitiesToVisited(cityIds, database);
}

export async function updateCountryVisaRule(
  iso2: string,
  visaRule: VisaRule | undefined,
  database: AtlasPessoalDB = db,
): Promise<boolean> {
  const existing = await database.countries.get(iso2);
  if (!existing) return false;

  const validated = visaRule ? visaRuleSchema.parse(visaRule) : undefined;
  await database.countries.update(iso2, {
    visaBR: validated,
    updatedAt: new Date().toISOString(),
  });
  return true;
}

export async function createCity(
  input: CreateCityInput,
  database: AtlasPessoalDB = db,
): Promise<City> {
  const parsed = cityInputSchema.parse(input);
  const now = new Date().toISOString();

  const city: City = {
    id: `city-${crypto.randomUUID()}`,
    countryIso2: parsed.countryIso2,
    subdivisionId: parsed.subdivisionId || undefined,
    nome: parsed.nome,
    tipo: parsed.tipo,
    status: parsed.status,
    lat: parsed.lat,
    lon: parsed.lon,
    descricao: parsed.descricao || undefined,
    createdAt: now,
    updatedAt: now,
  };

  await database.cities.add(city);
  return city;
}

export async function addCountryWish(
  input: CreateWishInput,
  database: AtlasPessoalDB = db,
): Promise<Wish> {
  const parsed = wishInputSchema.parse(input);
  const now = new Date().toISOString();

  const wish: Wish = {
    id: `wish-${crypto.randomUUID()}`,
    countryIso2: parsed.countryIso2,
    cityId: parsed.cityId || undefined,
    titulo: parsed.titulo,
    prioridade: parsed.prioridade,
    motivo: parsed.motivo || undefined,
    epoca: parsed.epoca || undefined,
    createdAt: now,
    updatedAt: now,
  };

  await database.wishes.add(wish);
  return wish;
}
