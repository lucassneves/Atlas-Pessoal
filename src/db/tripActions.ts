import { DateTime } from 'luxon';
import { z } from 'zod';
import { promoteCitiesToVisited } from '@/db/atlasActions';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { City, Country, Trip, TripDestination, TripStatus } from '@/types/models';

export const tripStatusSchema = z.enum([
  'ideia',
  'planejamento',
  'reservada',
  'andamento',
  'concluida',
  'cancelada',
]);

export const tripWalkingSchema = z.enum(['leve', 'moderada', 'intensa']);

export const tripInputSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome da viagem.'),
  status: tripStatusSchema.default('planejamento'),
  inicio: z.string().trim().optional(),
  fim: z.string().trim().optional(),
  dataEmAberto: z.string().trim().optional(),
  interesses: z.array(z.string().trim().min(1)).default([]),
  caminhada: tripWalkingSchema.default('moderada'),
  participantes: z.array(z.string().trim().min(1)).default(['Viajante']),
  orcamentoValor: z.number().nonnegative().optional(),
  orcamentoMoeda: z.string().trim().min(3).max(3).optional(),
  moedaLocal: z.string().trim().optional(),
  objetivos: z.string().trim().optional(),
});

export type TripInput = z.infer<typeof tripInputSchema>;

export function calculateNights(inicio?: string, fim?: string): number | undefined {
  if (!inicio || !fim) return undefined;
  const start = DateTime.fromISO(inicio).startOf('day');
  const end = DateTime.fromISO(fim).startOf('day');
  if (!start.isValid || !end.isValid) return undefined;
  const diff = Math.round(end.diff(start, 'days').days);
  return diff >= 0 ? diff : undefined;
}

export async function createTrip(
  input: TripInput,
  database: AtlasPessoalDB = db,
): Promise<Trip> {
  const parsed = tripInputSchema.parse(input);
  const now = new Date().toISOString();

  const hasBudget =
    typeof parsed.orcamentoValor === 'number' &&
    !Number.isNaN(parsed.orcamentoValor) &&
    parsed.orcamentoValor > 0;

  const trip: Trip = {
    id: `trip-${crypto.randomUUID()}`,
    nome: parsed.nome,
    status: parsed.status,
    inicio: parsed.inicio || undefined,
    fim: parsed.fim || undefined,
    dataEmAberto: !parsed.inicio && !parsed.fim ? parsed.dataEmAberto || undefined : undefined,
    interesses: parsed.interesses,
    caminhada: parsed.caminhada,
    participantes: parsed.participantes.length > 0 ? parsed.participantes : ['Viajante'],
    orcamento: hasBudget
      ? { valor: parsed.orcamentoValor!, moeda: parsed.orcamentoMoeda || 'BRL' }
      : undefined,
    moedaLocal: parsed.moedaLocal || undefined,
    objetivos: parsed.objetivos || undefined,
    createdAt: now,
    updatedAt: now,
  };

  await database.trips.add(trip);
  return trip;
}

export async function updateTrip(
  id: string,
  input: TripInput,
  database: AtlasPessoalDB = db,
): Promise<Trip | null> {
  const existing = await database.trips.get(id);
  if (!existing) return null;

  const parsed = tripInputSchema.parse(input);
  const now = new Date().toISOString();

  const hasBudget =
    typeof parsed.orcamentoValor === 'number' &&
    !Number.isNaN(parsed.orcamentoValor) &&
    parsed.orcamentoValor > 0;

  const updated: Trip = {
    ...existing,
    nome: parsed.nome,
    status: parsed.status,
    inicio: parsed.inicio || undefined,
    fim: parsed.fim || undefined,
    dataEmAberto: !parsed.inicio && !parsed.fim ? parsed.dataEmAberto || undefined : undefined,
    interesses: parsed.interesses,
    caminhada: parsed.caminhada,
    participantes: parsed.participantes.length > 0 ? parsed.participantes : ['Viajante'],
    orcamento: hasBudget
      ? { valor: parsed.orcamentoValor!, moeda: parsed.orcamentoMoeda || 'BRL' }
      : undefined,
    moedaLocal: parsed.moedaLocal || undefined,
    objetivos: parsed.objetivos || undefined,
    updatedAt: now,
  };

  await database.trips.put(updated);
  if (updated.status === 'concluida') {
    const dests = await database.tripDestinations.where('tripId').equals(id).toArray();
    await promoteCitiesToVisited(
      dests.map((d) => d.cityId),
      database,
      now,
    );
  }
  return updated;
}

export async function updateTripStatus(
  id: string,
  nextStatus: TripStatus,
  database: AtlasPessoalDB = db,
): Promise<{ unvisitedCountries: Country[]; promotedCitiesCount: number }> {
  const now = new Date().toISOString();
  await database.trips.update(id, {
    status: nextStatus,
    updatedAt: now,
  });

  if (nextStatus !== 'concluida') {
    return { unvisitedCountries: [], promotedCitiesCount: 0 };
  }

  // Regra 1: concluir viagem NUNCA marca país como visitado automaticamente; apenas sugere
  const dests = await database.tripDestinations.where('tripId').equals(id).toArray();
  const cityIds = Array.from(new Set(dests.map((d) => d.cityId)));
  if (cityIds.length === 0) return { unvisitedCountries: [], promotedCitiesCount: 0 };

  const promotedCitiesCount = await promoteCitiesToVisited(cityIds, database, now);

  const cities = (await database.cities.bulkGet(cityIds)).filter((c): c is City => Boolean(c));
  const countryIso2s = Array.from(new Set(cities.map((c) => c.countryIso2)));
  if (countryIso2s.length === 0) return { unvisitedCountries: [], promotedCitiesCount };

  const countries = (await database.countries.bulkGet(countryIso2s)).filter(
    (c): c is Country => Boolean(c),
  );
  const unvisitedCountries = countries.filter(
    (c) => c.status !== 'visitado' && c.status !== 'explorado',
  );

  return { unvisitedCountries, promotedCitiesCount };
}

export async function updateTripNotes(
  id: string,
  notas: string,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.trips.update(id, {
    notas,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteTrip(id: string, database: AtlasPessoalDB = db): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.trips,
      database.tripDestinations,
      database.activities,
      database.transportLegs,
      database.lodgings,
      database.packingItems,
      database.practicalInfos,
      database.budgetLines,
      database.tasks,
      database.places,
      database.expenses,
      database.travelDocs,
      database.memories,
      database.routeLines,
    ],
    async () => {
      const tripActivities = await database.activities.where('tripId').equals(id).toArray();
      const activityIds = new Set(tripActivities.map((a) => a.id));

      await database.tripDestinations.where('tripId').equals(id).delete();
      await database.activities.where('tripId').equals(id).delete();
      await database.transportLegs.where('tripId').equals(id).delete();
      await database.lodgings.where('tripId').equals(id).delete();
      await database.packingItems.where('tripId').equals(id).delete();
      await database.practicalInfos.where('tripId').equals(id).delete();
      await database.budgetLines.where('tripId').equals(id).delete();
      await database.tasks.where('tripId').equals(id).delete();

      await database.places
        .filter((p) => p.tripId === id || (Boolean(p.activityId) && activityIds.has(p.activityId!)))
        .modify((place) => {
          if (place.tripId === id) {
            place.tripId = undefined;
          }
          if (place.activityId && activityIds.has(place.activityId)) {
            place.activityId = undefined;
          }
        });

      const affectedExpenses = await database.expenses
        .filter(
          (e) =>
            e.tripId === id ||
            (Boolean(e.origemActivityId) && activityIds.has(e.origemActivityId!)),
        )
        .toArray();
      const draftIds = affectedExpenses.filter((e) => e.status === 'previsto').map((e) => e.id);
      if (draftIds.length > 0) {
        await database.expenses.bulkDelete(draftIds);
      }
      const realExpenses = affectedExpenses.filter((e) => e.status !== 'previsto');
      for (const exp of realExpenses) {
        await database.expenses.update(exp.id, {
          tripId: exp.tripId === id ? undefined : exp.tripId,
          origemActivityId:
            exp.origemActivityId && activityIds.has(exp.origemActivityId)
              ? undefined
              : exp.origemActivityId,
        });
      }

      await database.travelDocs.where('tripId').equals(id).modify({ tripId: undefined });
      await database.memories.where('tripId').equals(id).modify({ tripId: undefined });
      await database.routeLines.where('tripId').equals(id).modify({ tripId: undefined });

      await database.trips.delete(id);
    },
  );
}

export interface AddDestinationInput {
  tripId: string;
  cityId?: string;
  newCity?: {
    countryIso2: string;
    nome: string;
    tipo?: string;
    lat?: number;
    lon?: number;
  };
  inicio?: string;
  fim?: string;
  noites?: number;
  nota?: string;
}

export async function addTripDestination(
  input: AddDestinationInput,
  database: AtlasPessoalDB = db,
): Promise<TripDestination> {
  const now = new Date().toISOString();

  return database.transaction(
    'rw',
    [database.cities, database.tripDestinations, database.trips],
    async () => {
      const trip = await database.trips.get(input.tripId);
      const isCompletedTrip = trip?.status === 'concluida';
      let resolvedCityId = input.cityId;

      if (!resolvedCityId && input.newCity) {
        const cleanName = input.newCity.nome.trim();
        if (!cleanName) {
          throw new Error('Informe o nome da cidade de destino.');
        }

        const existingCities = await database.cities
          .where('countryIso2')
          .equals(input.newCity.countryIso2)
          .toArray();
        const duplicate = existingCities.find(
          (c) => c.nome.trim().toLocaleLowerCase('pt-BR') === cleanName.toLocaleLowerCase('pt-BR'),
        );

        if (duplicate) {
          resolvedCityId = duplicate.id;
        } else {
          const newCity: City = {
            id: `city-${crypto.randomUUID()}`,
            countryIso2: input.newCity.countryIso2,
            nome: cleanName,
            tipo: input.newCity.tipo?.trim() || 'Cidade',
            status: isCompletedTrip ? 'visitado' : 'nao_visitado',
            lat: input.newCity.lat,
            lon: input.newCity.lon,
            createdAt: now,
            updatedAt: now,
          };
          await database.cities.add(newCity);
          resolvedCityId = newCity.id;
        }
      }

      if (!resolvedCityId) {
        throw new Error('Selecione ou cadastre uma cidade para o destino.');
      }

      if (isCompletedTrip) {
        const linkedCity = await database.cities.get(resolvedCityId);
        if (
          linkedCity &&
          (linkedCity.status === 'nao_visitado' || linkedCity.status === 'desejo')
        ) {
          await database.cities.update(resolvedCityId, {
            status: 'visitado',
            updatedAt: now,
          });
        }
      }

      const existingDests = await database.tripDestinations
        .where('tripId')
        .equals(input.tripId)
        .sortBy('ordem');
      const nextOrder =
        existingDests.length > 0 ? Math.max(...existingDests.map((d) => d.ordem)) + 1 : 1;

      const computedNights =
        input.noites !== undefined ? input.noites : calculateNights(input.inicio, input.fim);

      const dest: TripDestination = {
        id: `dest-${crypto.randomUUID()}`,
        tripId: input.tripId,
        cityId: resolvedCityId,
        ordem: nextOrder,
        inicio: input.inicio || undefined,
        fim: input.fim || undefined,
        noites: computedNights,
        nota: input.nota?.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };

      await database.tripDestinations.add(dest);
      await database.trips.update(input.tripId, { updatedAt: now });
      return dest;
    },
  );
}

export async function updateTripDestination(
  id: string,
  patch: {
    cityId?: string;
    inicio?: string;
    fim?: string;
    noites?: number;
    nota?: string;
  },
  database: AtlasPessoalDB = db,
): Promise<TripDestination | null> {
  const existing = await database.tripDestinations.get(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextInicio = patch.inicio !== undefined ? patch.inicio || undefined : existing.inicio;
  const nextFim = patch.fim !== undefined ? patch.fim || undefined : existing.fim;
  const computedNights =
    patch.noites !== undefined ? patch.noites : calculateNights(nextInicio, nextFim);

  const updated: TripDestination = {
    ...existing,
    cityId: patch.cityId ?? existing.cityId,
    inicio: nextInicio,
    fim: nextFim,
    noites: computedNights,
    nota: patch.nota !== undefined ? patch.nota.trim() || undefined : existing.nota,
    updatedAt: now,
  };

  await database.tripDestinations.put(updated);
  await database.trips.update(existing.tripId, { updatedAt: now });
  const trip = await database.trips.get(existing.tripId);
  if (trip?.status === 'concluida') {
    await promoteCitiesToVisited([updated.cityId], database, now);
  }
  return updated;
}

export async function reorderTripDestination(
  tripId: string,
  destId: string,
  direction: 'up' | 'down',
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.transaction('rw', [database.tripDestinations, database.trips], async () => {
    const ordered = await database.tripDestinations
      .where('tripId')
      .equals(tripId)
      .sortBy('ordem');

    const index = ordered.findIndex((d) => d.id === destId);
    if (index === -1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= ordered.length) return;

    const reordered = [...ordered];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(targetIndex, 0, moved);

    const now = new Date().toISOString();
    await Promise.all(
      reordered.map((item, idx) =>
        database.tripDestinations.update(item.id, { ordem: idx + 1, updatedAt: now }),
      ),
    );
    await database.trips.update(tripId, { updatedAt: now });
  });
}

export async function deleteTripDestination(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<TripDestination | null> {
  const existing = await database.tripDestinations.get(id);
  if (!existing) return null;

  await database.transaction('rw', [database.tripDestinations, database.trips], async () => {
    await database.tripDestinations.delete(id);
    const remaining = await database.tripDestinations
      .where('tripId')
      .equals(existing.tripId)
      .sortBy('ordem');

    const now = new Date().toISOString();
    await Promise.all(
      remaining.map((item, idx) =>
        database.tripDestinations.update(item.id, { ordem: idx + 1, updatedAt: now }),
      ),
    );
    await database.trips.update(existing.tripId, { updatedAt: now });
  });

  return existing;
}

export async function restoreTripDestination(
  record: TripDestination,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.transaction('rw', [database.tripDestinations, database.trips], async () => {
    await database.tripDestinations.put(record);
    const all = await database.tripDestinations
      .where('tripId')
      .equals(record.tripId)
      .sortBy('ordem');
    const now = new Date().toISOString();
    await Promise.all(
      all.map((item, idx) =>
        database.tripDestinations.update(item.id, { ordem: idx + 1, updatedAt: now }),
      ),
    );
    await database.trips.update(record.tripId, { updatedAt: now });
  });
}
