import { DateTime } from 'luxon';
import { z } from 'zod';
import { db, type AtlasPessoalDB } from '@/db/database';
import { PLACE_CATEGORY_LABELS } from '@/db/placeActivityActions';
import type {
  Activity,
  BookingStatus,
  ExchangeRateEntry,
  Expense,
  Lodging,
  Money,
  TransitNight,
  TransportLeg,
  TransportType,
  Trip,
} from '@/types/models';
import { convertMoneyToBRL } from '@/utils/currency';
import { calculateFlightDurationMinutes, formatShortDate } from '@/utils/format';

export const TRANSPORT_TYPE_LABELS: Record<TransportType, string> = {
  voo: 'Voo',
  onibus: 'Ônibus',
  trem: 'Trem',
  carro: 'Carro',
  barco: 'Barco',
  outro: 'Outro',
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  reservada: 'Reservada',
  confirmado_pago: 'Confirmado / pago',
  cancelada: 'Cancelada',
};

export const BOOKING_STATUS_BADGE: Record<BookingStatus, 'reserved' | 'done' | 'cancelled'> = {
  reservada: 'reserved',
  confirmado_pago: 'done',
  cancelada: 'cancelled',
};

export const LODGING_TYPE_OPTIONS = [
  'Hotel',
  'Hostel',
  'Pousada',
  'Apartamento',
  'Casa',
  'Resort',
  'Camping',
  'Outro',
] as const;

export const COMMON_LODGING_AMENITIES = [
  'Wi-Fi',
  'Café incluso',
  'Estacionamento',
  'Ar-condicionado',
  'Cozinha',
  'Cancelamento grátis',
] as const;

const FALLBACK_TIMEZONES = [
  'America/Sao_Paulo',
  'America/Guayaquil',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Mexico_City',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Paris',
  'Europe/Madrid',
  'Europe/Rome',
  'Asia/Tokyo',
  'UTC',
];

export function getAvailableTimeZones(): string[] {
  try {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
    const values = intl.supportedValuesOf?.('timeZone');
    if (Array.isArray(values) && values.length > 0) {
      return values;
    }
  } catch {
    // Fallback para ambientes sem Intl.supportedValuesOf
  }
  return FALLBACK_TIMEZONES;
}

export function calculateLodgingNights(checkIn: string, checkOut: string): number {
  const start = DateTime.fromISO(checkIn.slice(0, 10)).startOf('day');
  const end = DateTime.fromISO(checkOut.slice(0, 10)).startOf('day');
  if (!start.isValid || !end.isValid) return 0;
  const diff = Math.round(end.diff(start, 'days').days);
  return diff > 0 ? diff : 0;
}

export function doesLegCoverNight(leg: TransportLeg, nightISO: string): boolean {
  if (leg.situacao === 'cancelada') return false;
  const departureDate = leg.partidaISO.slice(0, 10);
  const arrivalDate = leg.chegadaISO.slice(0, 10);
  return departureDate < arrivalDate && departureDate <= nightISO && nightISO < arrivalDate;
}

export interface TransitNightMatch {
  dateISO: string;
  source: 'transporte' | 'manual';
  meio: TransportType;
  label: string;
  leg?: TransportLeg;
  manualEntry?: TransitNight;
}

export interface TripNightCoverage {
  totalNights: number;
  lodgingNights: string[];
  transitNights: TransitNightMatch[];
  uncoveredNights: string[];
}

export function analyzeTripNightCoverage(
  trip: Pick<Trip, 'inicio' | 'fim' | 'noitesEmTransito'>,
  lodgings: Lodging[],
  transportLegs: TransportLeg[] = [],
): TripNightCoverage {
  if (!trip.inicio || !trip.fim) {
    return { totalNights: 0, lodgingNights: [], transitNights: [], uncoveredNights: [] };
  }
  const start = DateTime.fromISO(trip.inicio).startOf('day');
  const end = DateTime.fromISO(trip.fim).startOf('day');
  if (!start.isValid || !end.isValid || end <= start) {
    return { totalNights: 0, lodgingNights: [], transitNights: [], uncoveredNights: [] };
  }

  const activeLodgings = lodgings.filter((l) => l.situacao !== 'cancelada');
  const manualByDate = new Map<string, TransitNight>();
  for (const entry of trip.noitesEmTransito ?? []) {
    manualByDate.set(entry.data, entry);
  }

  const lodgingNights: string[] = [];
  const transitNights: TransitNightMatch[] = [];
  const uncoveredNights: string[] = [];
  let totalNights = 0;

  for (let cursor = start; cursor < end; cursor = cursor.plus({ days: 1 })) {
    const nightISO = cursor.toISODate();
    if (!nightISO) continue;
    totalNights += 1;

    const isCoveredByLodging = activeLodgings.some((lodging) => {
      const checkInDate = lodging.checkIn.slice(0, 10);
      const checkOutDate = lodging.checkOut.slice(0, 10);
      return checkInDate <= nightISO && nightISO < checkOutDate;
    });
    if (isCoveredByLodging) {
      lodgingNights.push(nightISO);
      continue;
    }

    const matchingLeg = transportLegs.find((leg) => doesLegCoverNight(leg, nightISO));
    if (matchingLeg) {
      const originLabel = matchingLeg.origem.iata ?? matchingLeg.origem.nome;
      const destLabel = matchingLeg.destino.iata ?? matchingLeg.destino.nome;
      transitNights.push({
        dateISO: nightISO,
        source: 'transporte',
        meio: matchingLeg.tipo,
        label: `${matchingLeg.companhia}${matchingLeg.numero ? ` ${matchingLeg.numero}` : ''} — ${originLabel} → ${destLabel}`,
        leg: matchingLeg,
      });
      continue;
    }

    const manualEntry = manualByDate.get(nightISO);
    if (manualEntry) {
      transitNights.push({
        dateISO: nightISO,
        source: 'manual',
        meio: manualEntry.meio,
        label: manualEntry.nota
          ? `${TRANSPORT_TYPE_LABELS[manualEntry.meio]} · ${manualEntry.nota}`
          : TRANSPORT_TYPE_LABELS[manualEntry.meio],
        manualEntry,
      });
      continue;
    }

    uncoveredNights.push(nightISO);
  }

  return { totalNights, lodgingNights, transitNights, uncoveredNights };
}

export function calculateUncoveredTripNights(
  trip: Pick<Trip, 'inicio' | 'fim' | 'noitesEmTransito'>,
  lodgings: Lodging[],
  transportLegs: TransportLeg[] = [],
): string[] {
  return analyzeTripNightCoverage(trip, lodgings, transportLegs).uncoveredNights;
}

export interface ConsolidatedBookingRow {
  id: string;
  sourceType: 'transporte' | 'hospedagem' | 'roteiro';
  sourceId: string;
  sortKey: string;
  dateLabel: string;
  timeLabel: string;
  title: string;
  subtitle: string;
  situacao: BookingStatus | 'reservada';
  codigo?: string;
  valor?: Money;
  valorBRL?: number;
  isCancelled: boolean;
}

export function buildConsolidatedBookings(params: {
  legs: TransportLeg[];
  lodgings: Lodging[];
  activities: Activity[];
  rateCache?: Record<string, ExchangeRateEntry>;
}): { rows: ConsolidatedBookingRow[]; totalActiveBRL: number } {
  const { legs, lodgings, activities, rateCache } = params;
  const rows: ConsolidatedBookingRow[] = [];

  for (const leg of legs) {
    const dateISO = leg.partidaISO.slice(0, 10);
    const timeLabel = leg.partidaISO.includes('T') ? leg.partidaISO.slice(11, 16) : '';
    const origemCode = leg.origem.iata ? `${leg.origem.iata} — ` : '';
    const destinoCode = leg.destino.iata ? `${leg.destino.iata} — ` : '';
    const valorBRL = leg.valor ? convertMoneyToBRL(leg.valor, rateCache).valorBRL : undefined;

    rows.push({
      id: `res-leg-${leg.id}`,
      sourceType: 'transporte',
      sourceId: leg.id,
      sortKey: leg.partidaISO,
      dateLabel: formatShortDate(dateISO),
      timeLabel,
      title: `${leg.companhia}${leg.numero ? ` ${leg.numero}` : ''} — ${origemCode}${leg.origem.nome} → ${destinoCode}${leg.destino.nome}`,
      subtitle: `${TRANSPORT_TYPE_LABELS[leg.tipo]} · transporte`,
      situacao: leg.situacao,
      codigo: leg.localizador,
      valor: leg.valor,
      valorBRL,
      isCancelled: leg.situacao === 'cancelada',
    });
  }

  for (const lodg of lodgings) {
    const dateISO = lodg.checkIn.slice(0, 10);
    const timeLabel = lodg.checkIn.includes('T') ? lodg.checkIn.slice(11, 16) : '';
    const valorBRL = lodg.valor ? convertMoneyToBRL(lodg.valor, rateCache).valorBRL : undefined;

    rows.push({
      id: `res-lodg-${lodg.id}`,
      sourceType: 'hospedagem',
      sourceId: lodg.id,
      sortKey: lodg.checkIn,
      dateLabel: formatShortDate(dateISO),
      timeLabel,
      title: lodg.nome,
      subtitle: `${lodg.tipo || 'Hospedagem'} · hospedagem`,
      situacao: lodg.situacao,
      codigo: lodg.codigo,
      valor: lodg.valor,
      valorBRL,
      isCancelled: lodg.situacao === 'cancelada',
    });
  }

  const periodLabels = { manha: '~Manhã', tarde: '~Tarde', noite: '~Noite' } as const;
  for (const act of activities) {
    if (act.situacao !== 'reservada') continue;
    const sortDate = act.data || '9999-12-31';
    const sortTime = act.inicio || '23:59';
    const timeLabel = act.inicio || (act.periodo ? periodLabels[act.periodo] : '');

    rows.push({
      id: `res-act-${act.id}`,
      sourceType: 'roteiro',
      sourceId: act.id,
      sortKey: `${sortDate}T${sortTime}`,
      dateLabel: act.data ? formatShortDate(act.data) : 'Sem data',
      timeLabel,
      title: act.titulo,
      subtitle: `${PLACE_CATEGORY_LABELS[act.categoria]} · roteiro`,
      situacao: 'reservada',
      isCancelled: false,
    });
  }

  rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  const totalActiveBRL = Number(
    rows
      .reduce((acc, row) => {
        if (row.isCancelled || row.valorBRL === undefined) return acc;
        return acc + row.valorBRL;
      }, 0)
      .toFixed(2),
  );

  return { rows, totalActiveBRL };
}

const moneySchema = z.object({
  valor: z.number().nonnegative(),
  moeda: z.string().trim().min(3).max(3),
});

export const transportLegInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().min(1),
  tipo: z.enum(['voo', 'onibus', 'trem', 'carro', 'barco', 'outro']),
  companhia: z.string().trim().min(1, 'Informe a companhia ou operadora.'),
  numero: z.string().trim().optional(),
  origem: z.object({
    iata: z.string().trim().max(5).optional(),
    nome: z.string().trim().min(1, 'Informe a origem.'),
    tz: z.string().trim().min(1, 'Informe o fuso horário de origem.'),
  }),
  destino: z.object({
    iata: z.string().trim().max(5).optional(),
    nome: z.string().trim().min(1, 'Informe o destino.'),
    tz: z.string().trim().min(1, 'Informe o fuso horário de destino.'),
  }),
  partidaISO: z.string().trim().min(10, 'Informe data e hora de partida.'),
  chegadaISO: z.string().trim().min(10, 'Informe data e hora de chegada.'),
  escalas: z
    .array(
      z.object({
        iata: z.string().trim().max(5).optional(),
        nome: z.string().trim().min(1, 'Informe o local da escala.'),
        duracaoMin: z.number().int().nonnegative().optional(),
      }),
    )
    .optional(),
  localizador: z.string().trim().optional(),
  situacao: z.enum(['reservada', 'confirmado_pago', 'cancelada']),
  valor: moneySchema.optional(),
  trasladoPartida: z.string().trim().optional(),
  trasladoChegada: z.string().trim().optional(),
  observacoes: z.string().trim().optional(),
});

export type SaveTransportLegInput = z.infer<typeof transportLegInputSchema>;

export const lodgingInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().min(1),
  nome: z.string().trim().min(1, 'Informe o nome da hospedagem.'),
  tipo: z.string().trim().optional(),
  cityId: z.string().optional(),
  checkIn: z.string().trim().min(10, 'Informe a data de check-in.'),
  checkOut: z.string().trim().min(10, 'Informe a data de check-out.'),
  endereco: z.string().trim().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  hospedes: z.number().int().positive().optional(),
  codigo: z.string().trim().optional(),
  valor: moneySchema.optional(),
  situacao: z.enum(['reservada', 'confirmado_pago', 'cancelada']),
  comodidades: z.array(z.string().trim().min(1)).optional(),
  seguranca: z.string().trim().optional(),
  pros: z.string().trim().optional(),
  contras: z.string().trim().optional(),
  link: z.string().trim().optional(),
  observacoes: z.string().trim().optional(),
});

export type SaveLodgingInput = z.infer<typeof lodgingInputSchema>;

async function syncBookingExpense(
  database: AtlasPessoalDB,
  params: {
    reservaId: string;
    tripId: string;
    cityId?: string;
    descricao: string;
    categoria: 'Transporte' | 'Hospedagem';
    data: string;
    situacao: BookingStatus;
    valor?: Money;
    now: string;
  },
): Promise<void> {
  // O índice `origemReservaId` não existe no schema v1; filtramos por `tripId` antes do filtro em memória
  const existingExpenses = await database.expenses
    .where('tripId')
    .equals(params.tripId)
    .filter((e) => e.origemReservaId === params.reservaId)
    .toArray();
  const draftExpense = existingExpenses.find((e) => e.status !== 'pago');

  const validMoney =
    params.valor && params.valor.valor > 0 ? params.valor : undefined;

  if (validMoney && params.situacao !== 'cancelada') {
    const settings = await database.settings.get('singleton');
    const { valorBRL, taxa } = convertMoneyToBRL(validMoney, settings?.rateCache);
    const expenseStatus: Expense['status'] =
      params.situacao === 'confirmado_pago' ? 'pago' : 'previsto';

    if (draftExpense) {
      await database.expenses.update(draftExpense.id, {
        cityId: params.cityId,
        descricao: params.descricao,
        categoria: params.categoria,
        data: params.data,
        valorOriginal: validMoney,
        taxa,
        valorBRL,
        status: expenseStatus,
        updatedAt: params.now,
      });
    } else if (existingExpenses.length === 0) {
      await database.expenses.add({
        id: `exp-${crypto.randomUUID()}`,
        tripId: params.tripId,
        cityId: params.cityId,
        descricao: params.descricao,
        categoria: params.categoria,
        data: params.data,
        valorOriginal: validMoney,
        taxa,
        valorBRL,
        status: expenseStatus,
        origemReservaId: params.reservaId,
        createdAt: params.now,
        updatedAt: params.now,
      });
    }
  } else if (draftExpense) {
    await database.expenses.delete(draftExpense.id);
  }
}

export interface DeletedBookingSnapshot<T> {
  item: T;
  draftExpenses: Expense[];
}

export async function saveTransportLeg(
  rawInput: SaveTransportLegInput,
  database: AtlasPessoalDB = db,
): Promise<TransportLeg> {
  const parsed = transportLegInputSchema.parse(rawInput);

  const durationMin = calculateFlightDurationMinutes(
    parsed.partidaISO,
    parsed.origem.tz,
    parsed.chegadaISO,
    parsed.destino.tz,
  );
  if (durationMin === null) {
    throw new Error(
      'O horário de chegada deve ser posterior ao de partida considerando os dois fusos horários.',
    );
  }

  const now = new Date().toISOString();
  const validValor =
    parsed.valor && parsed.valor.valor > 0
      ? { valor: parsed.valor.valor, moeda: parsed.valor.moeda.toUpperCase() }
      : undefined;

  return database.transaction(
    'rw',
    [database.transportLegs, database.expenses, database.settings],
    async () => {
      const existing = parsed.id ? await database.transportLegs.get(parsed.id) : undefined;
      const id = existing?.id ?? `leg-${crypto.randomUUID()}`;
      const cleanScales = parsed.escalas?.filter((s) => s.nome.trim().length > 0);

      const record: TransportLeg = {
        id,
        tripId: parsed.tripId,
        tipo: parsed.tipo,
        companhia: parsed.companhia,
        numero: parsed.numero || '',
        origem: {
          iata: parsed.origem.iata ? parsed.origem.iata.toUpperCase() : undefined,
          nome: parsed.origem.nome,
          tz: parsed.origem.tz,
        },
        destino: {
          iata: parsed.destino.iata ? parsed.destino.iata.toUpperCase() : undefined,
          nome: parsed.destino.nome,
          tz: parsed.destino.tz,
        },
        partidaISO: parsed.partidaISO,
        chegadaISO: parsed.chegadaISO,
        escalas: cleanScales && cleanScales.length > 0 ? cleanScales : undefined,
        localizador: parsed.localizador ? parsed.localizador.toUpperCase() : undefined,
        situacao: parsed.situacao,
        valor: validValor,
        trasladoPartida: parsed.trasladoPartida || undefined,
        trasladoChegada: parsed.trasladoChegada || undefined,
        observacoes: parsed.observacoes || undefined,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await database.transportLegs.put(record);

      const title = `${record.companhia}${record.numero ? ` ${record.numero}` : ''} — ${
        record.origem.iata ?? record.origem.nome
      } → ${record.destino.iata ?? record.destino.nome}`;

      await syncBookingExpense(database, {
        reservaId: id,
        tripId: record.tripId,
        descricao: title,
        categoria: 'Transporte',
        data: record.partidaISO.slice(0, 10),
        situacao: record.situacao,
        valor: validValor,
        now,
      });

      return record;
    },
  );
}

async function findDraftBookingExpenses(
  tripId: string,
  reservaId: string,
  database: AtlasPessoalDB,
): Promise<Expense[]> {
  const linked = await database.expenses
    .where('tripId')
    .equals(tripId)
    .filter((e) => e.origemReservaId === reservaId)
    .toArray();
  return linked.filter((e) => e.status === 'previsto');
}

async function deleteBookingWithExpenses<T extends { id: string; tripId: string }>(
  tableName: 'transportLegs' | 'lodgings',
  id: string,
  database: AtlasPessoalDB,
): Promise<DeletedBookingSnapshot<T> | null> {
  const table = database.table<T, string>(tableName);
  const existing = await table.get(id);
  if (!existing) return null;

  const draftExpenses = await findDraftBookingExpenses(existing.tripId, id, database);

  await database.transaction('rw', [table, database.expenses], async () => {
    await table.delete(id);
    if (draftExpenses.length > 0) {
      await database.expenses.bulkDelete(draftExpenses.map((e) => e.id));
    }
  });

  return { item: existing, draftExpenses };
}

async function restoreBookingWithExpenses<T extends { id: string }>(
  tableName: 'transportLegs' | 'lodgings',
  snapshot: DeletedBookingSnapshot<T>,
  database: AtlasPessoalDB,
): Promise<void> {
  const table = database.table<T, string>(tableName);
  await database.transaction('rw', [table, database.expenses], async () => {
    await table.put(snapshot.item);
    if (snapshot.draftExpenses.length > 0) {
      await database.expenses.bulkPut(snapshot.draftExpenses);
    }
  });
}

export async function deleteTransportLeg(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<DeletedBookingSnapshot<TransportLeg> | null> {
  return deleteBookingWithExpenses<TransportLeg>('transportLegs', id, database);
}

export async function restoreTransportLeg(
  snapshot: DeletedBookingSnapshot<TransportLeg>,
  database: AtlasPessoalDB = db,
): Promise<void> {
  return restoreBookingWithExpenses<TransportLeg>('transportLegs', snapshot, database);
}

export async function saveLodging(
  rawInput: SaveLodgingInput,
  database: AtlasPessoalDB = db,
): Promise<Lodging> {
  const parsed = lodgingInputSchema.parse(rawInput);

  const startDt = DateTime.fromISO(parsed.checkIn);
  const endDt = DateTime.fromISO(parsed.checkOut);
  if (!startDt.isValid || !endDt.isValid || endDt < startDt) {
    throw new Error('A data e hora de check-out devem ser posteriores ao check-in.');
  }

  const now = new Date().toISOString();
  const validValor =
    parsed.valor && parsed.valor.valor > 0
      ? { valor: parsed.valor.valor, moeda: parsed.valor.moeda.toUpperCase() }
      : undefined;

  return database.transaction(
    'rw',
    [database.lodgings, database.expenses, database.settings],
    async () => {
      const existing = parsed.id ? await database.lodgings.get(parsed.id) : undefined;
      const id = existing?.id ?? `lodg-${crypto.randomUUID()}`;

      const record: Lodging = {
        id,
        tripId: parsed.tripId,
        nome: parsed.nome,
        tipo: parsed.tipo || 'Hotel',
        cityId: parsed.cityId || undefined,
        checkIn: parsed.checkIn,
        checkOut: parsed.checkOut,
        endereco: parsed.endereco || undefined,
        lat: parsed.lat,
        lon: parsed.lon,
        hospedes: parsed.hospedes,
        codigo: parsed.codigo ? parsed.codigo.toUpperCase() : undefined,
        valor: validValor,
        situacao: parsed.situacao,
        comodidades:
          parsed.comodidades && parsed.comodidades.length > 0 ? parsed.comodidades : undefined,
        seguranca: parsed.seguranca || undefined,
        pros: parsed.pros || undefined,
        contras: parsed.contras || undefined,
        link: parsed.link || undefined,
        observacoes: parsed.observacoes || undefined,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await database.lodgings.put(record);

      await syncBookingExpense(database, {
        reservaId: id,
        tripId: record.tripId,
        cityId: record.cityId,
        descricao: `Hospedagem · ${record.nome}`,
        categoria: 'Hospedagem',
        data: record.checkIn.slice(0, 10),
        situacao: record.situacao,
        valor: validValor,
        now,
      });

      return record;
    },
  );
}

export async function deleteLodging(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<DeletedBookingSnapshot<Lodging> | null> {
  return deleteBookingWithExpenses<Lodging>('lodgings', id, database);
}

export async function restoreLodging(
  snapshot: DeletedBookingSnapshot<Lodging>,
  database: AtlasPessoalDB = db,
): Promise<void> {
  return restoreBookingWithExpenses<Lodging>('lodgings', snapshot, database);
}

export const transitNightsInputSchema = z.object({
  tripId: z.string().min(1),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data da noite em trânsito.'),
  noites: z.number().int().min(1).max(30).default(1),
  meio: z.enum(['voo', 'onibus', 'trem', 'carro', 'barco', 'outro']),
  nota: z.string().trim().max(200).optional(),
});

export type SaveTransitNightsInput = z.input<typeof transitNightsInputSchema>;

export async function saveTransitNights(
  rawInput: SaveTransitNightsInput,
  database: AtlasPessoalDB = db,
): Promise<TransitNight[]> {
  const parsed = transitNightsInputSchema.parse(rawInput);
  const baseDate = DateTime.fromISO(parsed.data).startOf('day');
  if (!baseDate.isValid) {
    throw new Error('Informe uma data válida para a noite em trânsito.');
  }

  return database.transaction('rw', [database.trips], async () => {
    const trip = await database.trips.get(parsed.tripId);
    if (!trip) {
      throw new Error('Viagem não encontrada.');
    }

    const byDate = new Map<string, TransitNight>();
    for (const entry of trip.noitesEmTransito ?? []) {
      byDate.set(entry.data, entry);
    }

    const created: TransitNight[] = [];
    const cleanNota = parsed.nota || undefined;
    for (let i = 0; i < parsed.noites; i++) {
      const dateISO = baseDate.plus({ days: i }).toISODate();
      if (!dateISO) continue;
      const entry: TransitNight = {
        data: dateISO,
        meio: parsed.meio,
        nota: cleanNota,
      };
      byDate.set(dateISO, entry);
      created.push(entry);
    }

    const nextEntries = Array.from(byDate.values()).sort((a, b) => a.data.localeCompare(b.data));
    await database.trips.update(trip.id, {
      noitesEmTransito: nextEntries.length > 0 ? nextEntries : undefined,
      updatedAt: new Date().toISOString(),
    });

    return created;
  });
}

export async function removeTransitNight(
  tripId: string,
  dateISO: string,
  database: AtlasPessoalDB = db,
): Promise<TransitNight | null> {
  return database.transaction('rw', [database.trips], async () => {
    const trip = await database.trips.get(tripId);
    if (!trip || !trip.noitesEmTransito?.length) return null;

    const removed = trip.noitesEmTransito.find((entry) => entry.data === dateISO) ?? null;
    if (!removed) return null;

    const remaining = trip.noitesEmTransito.filter((entry) => entry.data !== dateISO);
    await database.trips.update(trip.id, {
      noitesEmTransito: remaining.length > 0 ? remaining : undefined,
      updatedAt: new Date().toISOString(),
    });

    return removed;
  });
}

export async function restoreTransitNight(
  tripId: string,
  entry: TransitNight,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.transaction('rw', [database.trips], async () => {
    const trip = await database.trips.get(tripId);
    if (!trip) return;

    const byDate = new Map<string, TransitNight>();
    for (const existing of trip.noitesEmTransito ?? []) {
      byDate.set(existing.data, existing);
    }
    byDate.set(entry.data, entry);

    const nextEntries = Array.from(byDate.values()).sort((a, b) => a.data.localeCompare(b.data));
    await database.trips.update(trip.id, {
      noitesEmTransito: nextEntries,
      updatedAt: new Date().toISOString(),
    });
  });
}
