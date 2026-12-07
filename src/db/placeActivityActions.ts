import { z } from 'zod';
import {
  CATEGORY_PIN_DEFAULTS,
  PIN_ICON_VALUES,
  PLACE_CATEGORY_VALUES,
  normalizePinColor,
} from '@/config/pinCatalog';
import { db, type AtlasPessoalDB } from '@/db/database';
import { convertMoneyToBRL, type CurrencyConversionResult } from '@/utils/currency';
import type {
  Activity,
  ActivityStatus,
  DiaSemana,
  Expense,
  Money,
  OperatingHours,
  Place,
  PlaceCategory,
  PlacePriority,
  PlaceStatus,
} from '@/types/models';

export const PLACE_CATEGORY_LABELS: Record<PlaceCategory, string> = Object.fromEntries(
  PLACE_CATEGORY_VALUES.map((cat) => [cat, CATEGORY_PIN_DEFAULTS[cat].label]),
) as Record<PlaceCategory, string>;

export const PLACE_STATUS_LABELS: Record<PlaceStatus, string> = {
  quero_conhecer: 'Quero conhecer',
  planejada: 'Planejada',
  reservada: 'Reservada',
  visitado: 'Visitado',
  cancelada: 'Cancelada',
  nao_realizada: 'Não realizada',
};

export const PLACE_PRIORITY_LABELS: Record<PlacePriority, string> = {
  opcional: 'Opcional',
  alta: 'Alta prioridade',
  imperdivel: 'Imperdível',
};

export const ACTIVITY_STATUS_LABELS: Record<ActivityStatus, string> = {
  planejada: 'Planejada',
  reservada: 'Reservada',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
  nao_realizada: 'Não realizada',
};

export const TRANSPORT_MODE_OPTIONS = [
  'Caminhada',
  'Aplicativo de transporte',
  'Transporte público',
  'Táxi',
  'Carro próprio / alugado',
  'Bicicleta',
  'Barco',
  'Outro',
];

const diaSemanaSchema = z.enum(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']);

export const placeInputSchema = z.object({
  id: z.string().optional(),
  nome: z.string().trim().min(1, 'Informe o nome do lugar.'),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  countryIso2: z.string().min(2).max(2),
  cityId: z.string().optional(),
  cityName: z.string().trim().optional(),
  categoria: z.enum(PLACE_CATEGORY_VALUES),
  situacao: z.enum([
    'quero_conhecer',
    'planejada',
    'reservada',
    'visitado',
    'cancelada',
    'nao_realizada',
  ]),
  prioridade: z.enum(['opcional', 'alta', 'imperdivel']),
  tripId: z.string().optional(),
  itineraryDate: z.string().optional(), // '__none__' | 'sem_data' | 'YYYY-MM-DD'
  custo: z
    .object({
      valor: z.number().nonnegative(),
      moeda: z.string().min(3).max(3),
    })
    .optional(),
  horario: z
    .object({
      geral: z.string().optional(),
      porDia: z.record(diaSemanaSchema, z.string()).optional(),
    })
    .optional(),
  diasFecha: z.array(diaSemanaSchema).default([]),
  fechaFeriados: z.boolean().optional(),
  boaParaChuva: z.boolean().optional(),
  observacoes: z.string().trim().optional(),
  links: z.array(z.string().trim().min(1)).default([]),
  pinColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  pinIcon: z.enum(PIN_ICON_VALUES).optional(),
  grupo: z.string().trim().max(60).optional(),
});

export type SavePlaceInput = z.infer<typeof placeInputSchema>;

function mapPlaceStatusToActivityStatus(status: PlaceStatus): ActivityStatus {
  if (status === 'visitado') return 'realizada';
  if (status === 'reservada') return 'reservada';
  if (status === 'cancelada') return 'cancelada';
  if (status === 'nao_realizada') return 'nao_realizada';
  return 'planejada';
}

function cleanHorario(horario?: {
  geral?: string;
  porDia?: Partial<Record<DiaSemana, string>>;
}): OperatingHours | undefined {
  if (!horario) return undefined;
  const geral = horario.geral?.trim() || undefined;
  const porDiaEntries = Object.entries(horario.porDia ?? {}).filter(
    ([, v]) => typeof v === 'string' && v.trim().length > 0,
  );
  const porDia =
    porDiaEntries.length > 0
      ? (Object.fromEntries(
          porDiaEntries.map(([k, v]) => [k, (v as string).trim()]),
        ) as Partial<Record<DiaSemana, string>>)
      : undefined;

  if (!geral && !porDia) return undefined;
  return { geral, porDia };
}

async function resolveRateToBRL(
  money: Money,
  database: AtlasPessoalDB,
): Promise<CurrencyConversionResult> {
  if (money.moeda === 'BRL') {
    return convertMoneyToBRL(money);
  }
  const settings = await database.settings.get('singleton');
  return convertMoneyToBRL(money, settings?.rateCache);
}

export async function savePlace(
  rawInput: SavePlaceInput,
  database: AtlasPessoalDB = db,
): Promise<Place> {
  const parsed = placeInputSchema.parse(rawInput);
  const now = new Date().toISOString();

  return database.transaction(
    'rw',
    [database.places, database.cities, database.activities, database.expenses, database.settings],
    async () => {
      const existingPlace = parsed.id ? await database.places.get(parsed.id) : undefined;

      // Resolver cidade sem duplicar
      let resolvedCityId = parsed.cityId || undefined;
      const isPlaceVisited = parsed.situacao === 'visitado';
      if (!resolvedCityId && parsed.cityName) {
        const cleanCity = parsed.cityName.trim();
        const existingCities = await database.cities
          .where('countryIso2')
          .equals(parsed.countryIso2)
          .toArray();
        const match = existingCities.find(
          (c) => c.nome.trim().toLocaleLowerCase('pt-BR') === cleanCity.toLocaleLowerCase('pt-BR'),
        );
        if (match) {
          resolvedCityId = match.id;
        } else {
          const newCityId = `city-${crypto.randomUUID()}`;
          await database.cities.add({
            id: newCityId,
            countryIso2: parsed.countryIso2,
            nome: cleanCity,
            tipo: 'Cidade',
            status: isPlaceVisited ? 'visitado' : 'nao_visitado',
            lat: parsed.lat,
            lon: parsed.lon,
            createdAt: now,
            updatedAt: now,
          });
          resolvedCityId = newCityId;
        }
      }

      if (isPlaceVisited && resolvedCityId) {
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

      const placeId = existingPlace?.id ?? `place-${crypto.randomUUID()}`;
      const normalizedHorario = cleanHorario(parsed.horario);
      const validCost =
        parsed.custo && parsed.custo.valor > 0
          ? { valor: parsed.custo.valor, moeda: parsed.custo.moeda }
          : undefined;

      let linkedActivityId = existingPlace?.activityId;

      // Sincronizar Place -> Activity quando ligado a uma viagem
      if (parsed.tripId && parsed.itineraryDate && parsed.itineraryDate !== '__none__') {
        const nextActivityData =
          parsed.itineraryDate === 'sem_data' ? undefined : parsed.itineraryDate;
        const existingAct = linkedActivityId
          ? await database.activities.get(linkedActivityId)
          : undefined;

        if (existingAct && existingAct.tripId === parsed.tripId) {
          await database.activities.update(existingAct.id, {
            titulo: parsed.nome,
            categoria: parsed.categoria,
            prioridade: parsed.prioridade,
            cityId: resolvedCityId,
            data: nextActivityData,
            horario: normalizedHorario,
            diasFecha: parsed.diasFecha,
            fechaFeriados: parsed.fechaFeriados,
            boaParaChuva: parsed.boaParaChuva,
            updatedAt: now,
          });
          linkedActivityId = existingAct.id;
        } else {
          const newActId = `act-${crypto.randomUUID()}`;
          const sameDayActs = nextActivityData
            ? await database.activities
                .where('tripId')
                .equals(parsed.tripId)
                .filter((a) => a.data === nextActivityData)
                .toArray()
            : [];
          const nextOrder =
            sameDayActs.length > 0
              ? Math.max(...sameDayActs.map((a) => a.ordem ?? 0)) + 1
              : 1;

          await database.activities.add({
            id: newActId,
            tripId: parsed.tripId,
            placeId,
            titulo: parsed.nome,
            categoria: parsed.categoria,
            prioridade: parsed.prioridade,
            situacao: mapPlaceStatusToActivityStatus(parsed.situacao),
            cityId: resolvedCityId,
            data: nextActivityData,
            ordem: nextOrder,
            horario: normalizedHorario,
            diasFecha: parsed.diasFecha,
            fechaFeriados: parsed.fechaFeriados,
            boaParaChuva: parsed.boaParaChuva,
            createdAt: now,
            updatedAt: now,
          });
          linkedActivityId = newActId;
        }
      } else if (parsed.itineraryDate === '__none__' && linkedActivityId) {
        await database.activities.delete(linkedActivityId);
        linkedActivityId = undefined;
      } else if (linkedActivityId && parsed.tripId) {
        const existingAct = await database.activities.get(linkedActivityId);
        if (existingAct && existingAct.tripId === parsed.tripId) {
          await database.activities.update(existingAct.id, {
            titulo: parsed.nome,
            categoria: parsed.categoria,
            prioridade: parsed.prioridade,
            cityId: resolvedCityId,
            horario: normalizedHorario,
            diasFecha: parsed.diasFecha,
            fechaFeriados: parsed.fechaFeriados,
            boaParaChuva: parsed.boaParaChuva,
            updatedAt: now,
          });
        }
      }

      const placeRecord: Place = {
        id: placeId,
        nome: parsed.nome,
        lat: parsed.lat,
        lon: parsed.lon,
        countryIso2: parsed.countryIso2,
        cityId: resolvedCityId,
        categoria: parsed.categoria,
        situacao: parsed.situacao,
        prioridade: parsed.prioridade,
        tripId: parsed.tripId || undefined,
        activityId: linkedActivityId,
        custo: validCost,
        horario: normalizedHorario,
        diasFecha: parsed.diasFecha,
        fechaFeriados: parsed.fechaFeriados,
        boaParaChuva: parsed.boaParaChuva,
        observacoes: parsed.observacoes || undefined,
        links: parsed.links,
        pinColor: normalizePinColor(parsed.pinColor),
        pinIcon: parsed.pinIcon || undefined,
        grupo: parsed.grupo || undefined,
        isCasa: existingPlace?.isCasa,
        createdAt: existingPlace?.createdAt ?? now,
        updatedAt: now,
      };

      await database.places.put(placeRecord);

      // Sincronizar Place -> Expense prevista (Regra 6)
      const existingExpenses = await database.expenses
        .where('origemPlaceId')
        .equals(placeId)
        .toArray();
      const draftExpense = existingExpenses.find((e) => e.status !== 'pago');

      if (parsed.tripId && validCost) {
        const { valorBRL, taxa } = await resolveRateToBRL(validCost, database);
        const expenseDate =
          parsed.itineraryDate &&
          parsed.itineraryDate !== '__none__' &&
          parsed.itineraryDate !== 'sem_data'
            ? parsed.itineraryDate
            : now.slice(0, 10);

        if (draftExpense) {
          await database.expenses.update(draftExpense.id, {
            tripId: parsed.tripId,
            cityId: resolvedCityId,
            descricao: parsed.nome,
            data: expenseDate,
            valorOriginal: validCost,
            taxa,
            valorBRL,
            origemActivityId: linkedActivityId,
            updatedAt: now,
          });
        } else if (existingExpenses.length === 0) {
          await database.expenses.add({
            id: `exp-${crypto.randomUUID()}`,
            tripId: parsed.tripId,
            cityId: resolvedCityId,
            descricao: parsed.nome,
            categoria: 'Ingressos',
            data: expenseDate,
            valorOriginal: validCost,
            taxa,
            valorBRL,
            status: 'previsto',
            origemPlaceId: placeId,
            origemActivityId: linkedActivityId,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else if (draftExpense && (!parsed.tripId || !validCost)) {
        await database.expenses.delete(draftExpense.id);
      }

      return placeRecord;
    },
  );
}

export async function movePlaceCoordinates(
  id: string,
  lat: number,
  lon: number,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.places.update(id, {
    lat: Number(lat.toFixed(5)),
    lon: Number(lon.toFixed(5)),
    updatedAt: new Date().toISOString(),
  });
}

export interface DeletedPlaceSnapshot {
  place: Place;
  linkedActivity?: Activity;
  draftExpenses: Expense[];
  unlinkedRealExpenseIds?: string[];
}

export async function deletePlace(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<DeletedPlaceSnapshot | null> {
  return database.transaction(
    'rw',
    [database.places, database.activities, database.expenses],
    async () => {
      const existing = await database.places.get(id);
      if (!existing) return null;

      const linkedActivity = existing.activityId
        ? await database.activities.get(existing.activityId)
        : undefined;
      const expenses = await database.expenses.where('origemPlaceId').equals(id).toArray();
      const draftExpenses = expenses.filter((e) => e.status === 'previsto');
      const realExpenses = expenses.filter((e) => e.status !== 'previsto');
      const unlinkedRealExpenseIds = realExpenses.map((e) => e.id);

      await database.places.delete(id);
      if (linkedActivity) {
        await database.activities.delete(linkedActivity.id);
      }
      if (draftExpenses.length > 0) {
        await database.expenses.bulkDelete(draftExpenses.map((e) => e.id));
      }
      for (const realExp of realExpenses) {
        await database.expenses.update(realExp.id, { origemPlaceId: undefined });
      }

      return { place: existing, linkedActivity, draftExpenses, unlinkedRealExpenseIds };
    },
  );
}

export async function restorePlace(
  snapshot: DeletedPlaceSnapshot,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.transaction(
    'rw',
    [database.places, database.activities, database.expenses],
    async () => {
      await database.places.put(snapshot.place);
      if (snapshot.linkedActivity) {
        await database.activities.put(snapshot.linkedActivity);
      }
      if (snapshot.draftExpenses.length > 0) {
        await database.expenses.bulkPut(snapshot.draftExpenses);
      }
      for (const expId of snapshot.unlinkedRealExpenseIds ?? []) {
        await database.expenses.update(expId, { origemPlaceId: snapshot.place.id });
      }
    },
  );
}

export async function setHomeLocation(
  lat: number,
  lon: number,
  nome: string,
  database: AtlasPessoalDB = db,
): Promise<void> {
  const now = new Date().toISOString();
  const roundedLat = Number(lat.toFixed(5));
  const roundedLon = Number(lon.toFixed(5));
  const cleanName = nome.trim() || 'Minha casa';

  await database.transaction('rw', [database.settings, database.places], async () => {
    await database.settings.update('singleton', {
      casa: { lat: roundedLat, lon: roundedLon, nome: cleanName },
      updatedAt: now,
    });

    const homePlaces = await database.places.filter((p) => Boolean(p.isCasa)).toArray();
    const firstHome = homePlaces[0];
    if (firstHome) {
      await database.places.update(firstHome.id, {
        nome: `Minha casa (${cleanName})`,
        lat: roundedLat,
        lon: roundedLon,
        updatedAt: now,
      });
    } else {
      await database.places.add({
        id: `place-casa-${crypto.randomUUID()}`,
        nome: `Minha casa (${cleanName})`,
        lat: roundedLat,
        lon: roundedLon,
        countryIso2: 'BR',
        categoria: 'outro',
        situacao: 'visitado',
        prioridade: 'opcional',
        diasFecha: [],
        links: [],
        isCasa: true,
        createdAt: now,
        updatedAt: now,
      });
    }
  });
}

export const activityInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().min(1),
  placeId: z.string().optional(),
  titulo: z.string().trim().min(1, 'Informe o título da atividade.'),
  categoria: z.enum(PLACE_CATEGORY_VALUES),
  prioridade: z.enum(['opcional', 'alta', 'imperdivel']),
  situacao: z.enum(['planejada', 'reservada', 'realizada', 'cancelada', 'nao_realizada']),
  cityId: z.string().optional(),
  data: z.string().optional(),
  periodo: z.enum(['manha', 'tarde', 'noite']).optional(),
  inicio: z.string().optional(),
  fim: z.string().optional(),
  duracaoMin: z.number().int().nonnegative().optional(),
  horario: z
    .object({
      geral: z.string().optional(),
      porDia: z.record(diaSemanaSchema, z.string()).optional(),
    })
    .optional(),
  diasFecha: z.array(diaSemanaSchema).default([]),
  fechaFeriados: z.boolean().optional(),
  deslocamento: z
    .object({
      origem: z.string().trim(),
      meio: z.string().trim(),
      minutos: z.number().int().nonnegative().optional(),
    })
    .optional(),
  boaParaChuva: z.boolean().optional(),
  rascunho: z.boolean().optional(),
});

export type SaveActivityInput = z.infer<typeof activityInputSchema>;

export async function saveActivity(
  rawInput: SaveActivityInput,
  database: AtlasPessoalDB = db,
): Promise<Activity> {
  const parsed = activityInputSchema.parse(rawInput);
  const now = new Date().toISOString();

  return database.transaction('rw', [database.activities, database.places], async () => {
    const existing = parsed.id ? await database.activities.get(parsed.id) : undefined;
    const id = existing?.id ?? `act-${crypto.randomUUID()}`;
    const normalizedHorario = cleanHorario(parsed.horario);

    let ordem = existing?.ordem;
    if (!ordem) {
      const sameDay = await database.activities
        .where('tripId')
        .equals(parsed.tripId)
        .filter((a) => (a.data ?? '') === (parsed.data ?? ''))
        .toArray();
      ordem = sameDay.length > 0 ? Math.max(...sameDay.map((a) => a.ordem ?? 0)) + 1 : 1;
    }

    const record: Activity = {
      id,
      tripId: parsed.tripId,
      placeId: parsed.placeId ?? existing?.placeId,
      titulo: parsed.titulo,
      categoria: parsed.categoria,
      prioridade: parsed.prioridade,
      situacao: parsed.situacao,
      cityId: parsed.cityId || undefined,
      data: parsed.data || undefined,
      periodo: parsed.inicio ? undefined : parsed.periodo,
      inicio: parsed.inicio || undefined,
      fim: parsed.fim || undefined,
      duracaoMin: parsed.duracaoMin,
      ordem,
      horario: normalizedHorario,
      diasFecha: parsed.diasFecha,
      fechaFeriados: parsed.fechaFeriados,
      deslocamento:
        parsed.deslocamento && parsed.deslocamento.origem
          ? parsed.deslocamento
          : undefined,
      boaParaChuva: parsed.boaParaChuva,
      rascunho: parsed.rascunho,
      origemSugestaoId: existing?.origemSugestaoId,
      alertasIgnorados: existing?.alertasIgnorados,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await database.activities.put(record);

    if (record.placeId) {
      await database.places.update(record.placeId, {
        horario: normalizedHorario,
        diasFecha: parsed.diasFecha,
        fechaFeriados: parsed.fechaFeriados,
        boaParaChuva: parsed.boaParaChuva,
        updatedAt: now,
      });
    }

    return record;
  });
}

export async function deleteActivity(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<Activity | null> {
  const existing = await database.activities.get(id);
  if (!existing) return null;

  await database.transaction('rw', [database.activities, database.places], async () => {
    await database.activities.delete(id);
    if (existing.placeId) {
      await database.places.update(existing.placeId, { activityId: undefined });
    }
  });

  return existing;
}

export async function restoreActivity(
  record: Activity,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.transaction('rw', [database.activities, database.places], async () => {
    await database.activities.put(record);
    if (record.placeId) {
      await database.places.update(record.placeId, { activityId: record.id });
    }
  });
}

export async function importPlaceToItinerary(
  tripId: string,
  placeId: string,
  dateChoice: string, // 'sem_data' | 'YYYY-MM-DD'
  database: AtlasPessoalDB = db,
): Promise<Activity | null> {
  const place = await database.places.get(placeId);
  if (!place) return null;

  const saved = await savePlace(
    {
      id: place.id,
      nome: place.nome,
      lat: place.lat,
      lon: place.lon,
      countryIso2: place.countryIso2,
      cityId: place.cityId,
      categoria: place.categoria,
      situacao: place.situacao,
      prioridade: place.prioridade,
      tripId,
      itineraryDate: dateChoice,
      custo: place.custo,
      horario: place.horario,
      diasFecha: place.diasFecha,
      fechaFeriados: place.fechaFeriados,
      boaParaChuva: place.boaParaChuva,
      observacoes: place.observacoes,
      links: place.links,
    },
    database,
  );

  if (!saved.activityId) return null;
  return (await database.activities.get(saved.activityId)) ?? null;
}

export async function addSuggestionToItinerary(
  tripId: string,
  suggestion:
    | { kind: 'activity'; activity: Activity }
    | { kind: 'place'; place: Place },
  targetDate?: string,
  database: AtlasPessoalDB = db,
): Promise<Activity> {
  const now = new Date().toISOString();
  const id = `act-${crypto.randomUUID()}`;

  const data = targetDate && targetDate !== 'sem_data' ? targetDate : undefined;

  const record: Activity =
    suggestion.kind === 'activity'
      ? {
          id,
          tripId,
          placeId: suggestion.activity.placeId,
          titulo: suggestion.activity.titulo,
          categoria: suggestion.activity.categoria,
          prioridade: suggestion.activity.prioridade,
          situacao: 'planejada',
          cityId: suggestion.activity.cityId,
          data,
          duracaoMin: suggestion.activity.duracaoMin,
          horario: suggestion.activity.horario,
          diasFecha: suggestion.activity.diasFecha ?? [],
          fechaFeriados: suggestion.activity.fechaFeriados,
          boaParaChuva: suggestion.activity.boaParaChuva,
          origemSugestaoId: suggestion.activity.id,
          createdAt: now,
          updatedAt: now,
        }
      : {
          id,
          tripId,
          placeId: suggestion.place.id,
          titulo: suggestion.place.nome,
          categoria: suggestion.place.categoria,
          prioridade: suggestion.place.prioridade,
          situacao: 'planejada',
          cityId: suggestion.place.cityId,
          data,
          horario: suggestion.place.horario,
          diasFecha: suggestion.place.diasFecha ?? [],
          fechaFeriados: suggestion.place.fechaFeriados,
          boaParaChuva: suggestion.place.boaParaChuva,
          origemSugestaoId: suggestion.place.id,
          createdAt: now,
          updatedAt: now,
        };

  await database.activities.add(record);
  return record;
}

export async function ignoreActivityAlert(
  activityId: string,
  alertId: string,
  database: AtlasPessoalDB = db,
): Promise<void> {
  const existing = await database.activities.get(activityId);
  if (!existing) return;
  const current = new Set(existing.alertasIgnorados ?? []);
  if (current.has(alertId)) return;
  current.add(alertId);
  await database.activities.update(activityId, {
    alertasIgnorados: Array.from(current),
    updatedAt: new Date().toISOString(),
  });
}

export async function clearIgnoredActivityAlerts(
  activityId: string,
  database: AtlasPessoalDB = db,
): Promise<void> {
  const existing = await database.activities.get(activityId);
  if (!existing) return;
  await database.activities.update(activityId, {
    alertasIgnorados: [],
    updatedAt: new Date().toISOString(),
  });
}
