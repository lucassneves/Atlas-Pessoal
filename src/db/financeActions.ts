import { DateTime } from 'luxon';
import { z } from 'zod';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { BadgeVariant } from '@/components/ui/Badge';
import type {
  BudgetLine,
  City,
  ExchangeRateEntry,
  Expense,
  Settings,
  Trip,
} from '@/types/models';
import { convertMoneyToBRL } from '@/utils/currency';

export const DEFAULT_EXPENSE_CATEGORIES: readonly string[] = [
  'Transporte',
  'Hospedagem',
  'Alimentação',
  'Ingressos',
  'Passeios',
  'Compras',
  'Documentos',
  'Seguro',
  'Conectividade',
  'Outros',
];

export const DEFAULT_PAYMENT_METHODS: readonly string[] = [
  'Cartão de crédito',
  'Cartão de débito',
  'Cartão internacional (Wise/Nomad)',
  'Pix',
  'Dinheiro / Espécie',
  'Transferência',
];

export const EXPENSE_STATUS_VALUES = ['previsto', 'a_pagar', 'pago'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUS_VALUES)[number];

export const EXPENSE_STATUS_LABELS: Record<ExpenseStatus, string> = {
  previsto: 'Previsto',
  a_pagar: 'A pagar',
  pago: 'Pago',
};

export const EXPENSE_STATUS_BADGE: Record<ExpenseStatus, BadgeVariant> = {
  previsto: 'planning',
  a_pagar: 'reserved',
  pago: 'done',
};

export function getExpenseCategories(settings?: Settings): string[] {
  const saved = settings?.expenseCategories;
  if (saved && saved.length > 0) return saved;
  return [...DEFAULT_EXPENSE_CATEGORIES];
}

export function getPaymentMethods(settings?: Settings): string[] {
  const saved = settings?.paymentMethods;
  if (saved && saved.length > 0) return saved;
  return [...DEFAULT_PAYMENT_METHODS];
}

export async function saveFinanceLists(
  categories: string[],
  paymentMethods: string[],
  database: AtlasPessoalDB = db,
): Promise<void> {
  const cleanCats = Array.from(
    new Set(categories.map((c) => c.trim()).filter(Boolean)),
  );
  const cleanMethods = Array.from(
    new Set(paymentMethods.map((m) => m.trim()).filter(Boolean)),
  );

  await database.settings.update('singleton', {
    expenseCategories: cleanCats.length > 0 ? cleanCats : [...DEFAULT_EXPENSE_CATEGORIES],
    paymentMethods: cleanMethods.length > 0 ? cleanMethods : [...DEFAULT_PAYMENT_METHODS],
    updatedAt: new Date().toISOString(),
  });
}

export const expenseInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().optional(),
  cityId: z.string().optional(),
  descricao: z.string().trim().min(1, 'Informe a descrição da despesa.'),
  categoria: z.string().trim().min(1, 'Informe a categoria.'),
  formaPagamento: z.string().trim().optional(),
  data: z.string().trim().min(8, 'Informe a data da despesa.'),
  valorOriginal: z.object({
    valor: z.number().nonnegative('O valor não pode ser negativo.'),
    moeda: z.string().trim().min(3).max(3),
  }),
  manualRate: z.number().positive().optional(),
  status: z.enum(EXPENSE_STATUS_VALUES),
});

export type SaveExpenseInput = z.infer<typeof expenseInputSchema>;

export async function saveExpense(
  rawInput: SaveExpenseInput,
  database: AtlasPessoalDB = db,
): Promise<Expense> {
  const parsed = expenseInputSchema.parse(rawInput);
  const now = new Date().toISOString();

  return database.transaction('rw', [database.expenses, database.settings], async () => {
    const existing = parsed.id ? await database.expenses.get(parsed.id) : undefined;
    const settings = await database.settings.get('singleton');
    const currency = parsed.valorOriginal.moeda.toUpperCase();
    const money = { valor: Number(parsed.valorOriginal.valor.toFixed(2)), moeda: currency };

    const { valorBRL, taxa } = convertMoneyToBRL(
      money,
      settings?.rateCache,
      parsed.manualRate,
      now.slice(0, 10),
    );

    const record: Expense = {
      id: existing?.id ?? `exp-${crypto.randomUUID()}`,
      tripId: parsed.tripId || undefined,
      cityId: parsed.cityId || undefined,
      descricao: parsed.descricao,
      categoria: parsed.categoria,
      formaPagamento: parsed.formaPagamento || undefined,
      data: parsed.data,
      valorOriginal: money,
      taxa: currency === 'BRL' ? undefined : taxa ?? existing?.taxa,
      valorBRL:
        currency !== 'BRL' && !taxa && existing?.valorOriginal.moeda === currency && !parsed.manualRate
          ? Number(((existing.taxa?.valor ?? 1) * money.valor).toFixed(2))
          : valorBRL,
      status: parsed.status,
      origemPlaceId: existing?.origemPlaceId,
      origemActivityId: existing?.origemActivityId,
      origemReservaId: existing?.origemReservaId,
      origemDocId: existing?.origemDocId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await database.expenses.put(record);
    return record;
  });
}

export async function markExpenseAsPaid(
  id: string,
  params?: {
    realValorOriginal?: number;
    realMoeda?: string;
    manualRate?: number;
    formaPagamento?: string;
    dataPagamento?: string;
  },
  database: AtlasPessoalDB = db,
): Promise<Expense | null> {
  const existing = await database.expenses.get(id);
  if (!existing) return null;

  return saveExpense(
    {
      id: existing.id,
      tripId: existing.tripId,
      cityId: existing.cityId,
      descricao: existing.descricao,
      categoria: existing.categoria,
      formaPagamento: params?.formaPagamento ?? existing.formaPagamento,
      data: params?.dataPagamento || existing.data,
      valorOriginal: {
        valor: params?.realValorOriginal ?? existing.valorOriginal.valor,
        moeda: params?.realMoeda ?? existing.valorOriginal.moeda,
      },
      manualRate: params?.manualRate,
      status: 'pago',
    },
    database,
  );
}

export async function deleteExpense(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<Expense | null> {
  const existing = await database.expenses.get(id);
  if (!existing) return null;
  await database.expenses.delete(id);
  return existing;
}

export async function restoreExpense(
  snapshot: Expense,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.expenses.put(snapshot);
}

export const budgetLineInputSchema = z.object({
  id: z.string().optional(),
  tripId: z.string().min(1),
  categoria: z.string().trim().min(1, 'Informe a categoria.'),
  cityId: z.string().optional(),
  reserva: z.number().nonnegative().optional(),
  orcado: z.number().nonnegative('Informe um valor orçado válido.'),
});

export type SaveBudgetLineInput = z.infer<typeof budgetLineInputSchema>;

export async function saveBudgetLine(
  rawInput: SaveBudgetLineInput,
  database: AtlasPessoalDB = db,
): Promise<BudgetLine> {
  const parsed = budgetLineInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const existing = parsed.id ? await database.budgetLines.get(parsed.id) : undefined;

  const record: BudgetLine = {
    id: existing?.id ?? `budget-${crypto.randomUUID()}`,
    tripId: parsed.tripId,
    categoria: parsed.categoria,
    cityId: parsed.cityId || undefined,
    reserva: parsed.reserva && parsed.reserva > 0 ? Number(parsed.reserva.toFixed(2)) : undefined,
    orcado: Number(parsed.orcado.toFixed(2)),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await database.budgetLines.put(record);
  return record;
}

export async function deleteBudgetLine(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<BudgetLine | null> {
  const existing = await database.budgetLines.get(id);
  if (!existing) return null;
  await database.budgetLines.delete(id);
  return existing;
}

export async function restoreBudgetLine(
  snapshot: BudgetLine,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.budgetLines.put(snapshot);
}

export interface CategoryComparisonRow {
  categoria: string;
  orcado: number;
  previsto: number;
  gasto: number;
  diferenca: number | null;
}

export interface BreakdownRow {
  label: string;
  pago: number;
  previsto: number;
  total: number;
}

export interface TripFinanceSummary {
  budgetBRL: number;
  hasBudget: boolean;
  paidBRL: number;
  estimatedBRL: number;
  projectedTotalBRL: number;
  balanceBRL: number;
  usedPercent: number;
  tripDays: number | null;
  participantsCount: number;
  perDayBRL: number | null;
  perPersonBRL: number;
  categoryComparison: CategoryComparisonRow[];
  byCity: BreakdownRow[];
  byPaymentMethod: BreakdownRow[];
}

export function getTripDurationDays(trip: Pick<Trip, 'inicio' | 'fim'>): number | null {
  if (!trip.inicio || !trip.fim) return null;
  const start = DateTime.fromISO(trip.inicio, { zone: 'utc' }).startOf('day');
  const end = DateTime.fromISO(trip.fim, { zone: 'utc' }).startOf('day');
  if (!start.isValid || !end.isValid || end < start) return null;
  return Math.max(1, Math.round(end.diff(start, 'days').days) + 1);
}

export function computeTripFinanceSummary(
  trip: Trip,
  expenses: Expense[],
  budgetLines: BudgetLine[],
  cities: City[],
  rateCache?: Record<string, ExchangeRateEntry>,
): TripFinanceSummary {
  const cityById = new Map(cities.map((c) => [c.id, c.nome]));

  const detailedBudgetBRL = budgetLines.reduce(
    (sum, line) => sum + line.orcado + (line.reserva ?? 0),
    0,
  );
  const tripBudgetBRL = trip.orcamento
    ? convertMoneyToBRL(trip.orcamento, rateCache).valorBRL
    : detailedBudgetBRL;

  const hasBudget = Boolean(trip.orcamento) || budgetLines.length > 0;
  const budgetBRL = Number(tripBudgetBRL.toFixed(2));

  let paidBRL = 0;
  let estimatedBRL = 0;

  const catMap = new Map<string, { orcado: number; previsto: number; gasto: number }>();
  const cityMap = new Map<string, { pago: number; previsto: number }>();
  const methodMap = new Map<string, { pago: number; previsto: number }>();

  for (const line of budgetLines) {
    const entry = catMap.get(line.categoria) ?? { orcado: 0, previsto: 0, gasto: 0 };
    entry.orcado += line.orcado + (line.reserva ?? 0);
    catMap.set(line.categoria, entry);
  }

  for (const exp of expenses) {
    const catEntry = catMap.get(exp.categoria) ?? { orcado: 0, previsto: 0, gasto: 0 };
    if (exp.status === 'pago') {
      paidBRL += exp.valorBRL;
      catEntry.gasto += exp.valorBRL;
    } else {
      estimatedBRL += exp.valorBRL;
      catEntry.previsto += exp.valorBRL;
    }
    catMap.set(exp.categoria, catEntry);

    if (exp.cityId) {
      const cityName = cityById.get(exp.cityId);
      if (cityName) {
        const cEntry = cityMap.get(cityName) ?? { pago: 0, previsto: 0 };
        if (exp.status === 'pago') cEntry.pago += exp.valorBRL;
        else cEntry.previsto += exp.valorBRL;
        cityMap.set(cityName, cEntry);
      }
    }

    if (exp.formaPagamento?.trim()) {
      const method = exp.formaPagamento.trim();
      const mEntry = methodMap.get(method) ?? { pago: 0, previsto: 0 };
      if (exp.status === 'pago') mEntry.pago += exp.valorBRL;
      else mEntry.previsto += exp.valorBRL;
      methodMap.set(method, mEntry);
    }
  }

  paidBRL = Number(paidBRL.toFixed(2));
  estimatedBRL = Number(estimatedBRL.toFixed(2));
  const projectedTotalBRL = Number((paidBRL + estimatedBRL).toFixed(2));
  const balanceBRL = Number((budgetBRL - paidBRL).toFixed(2));
  const usedPercent = budgetBRL > 0 ? Math.min(999, Math.round((paidBRL / budgetBRL) * 100)) : 0;

  const tripDays = getTripDurationDays(trip);
  const participantsCount = Math.max(1, trip.participantes.length);
  const perDayBRL = tripDays ? Number((paidBRL / tripDays).toFixed(2)) : null;
  const perPersonBRL = Number((paidBRL / participantsCount).toFixed(2));

  const categoryComparison: CategoryComparisonRow[] = Array.from(catMap.entries())
    .map(([categoria, v]) => ({
      categoria,
      orcado: Number(v.orcado.toFixed(2)),
      previsto: Number(v.previsto.toFixed(2)),
      gasto: Number(v.gasto.toFixed(2)),
      diferenca: v.orcado > 0 ? Number((v.orcado - v.gasto).toFixed(2)) : null,
    }))
    .sort((a, b) => b.gasto + b.previsto + b.orcado - (a.gasto + a.previsto + a.orcado));

  const toBreakdown = (map: Map<string, { pago: number; previsto: number }>): BreakdownRow[] =>
    Array.from(map.entries())
      .map(([label, v]) => ({
        label,
        pago: Number(v.pago.toFixed(2)),
        previsto: Number(v.previsto.toFixed(2)),
        total: Number((v.pago + v.previsto).toFixed(2)),
      }))
      .sort((a, b) => b.total - a.total);

  return {
    budgetBRL,
    hasBudget,
    paidBRL,
    estimatedBRL,
    projectedTotalBRL,
    balanceBRL,
    usedPercent,
    tripDays,
    participantsCount,
    perDayBRL,
    perPersonBRL,
    categoryComparison,
    byCity: toBreakdown(cityMap),
    byPaymentMethod: toBreakdown(methodMap),
  };
}

export interface GlobalTripFinanceRow {
  trip: Trip;
  budgetBRL: number | null;
  paidBRL: number;
  estimatedBRL: number;
  diffBRL: number | null;
  perDayBRL: number | null;
  perPersonBRL: number;
}

export interface GlobalFinanceSummary {
  availableYears: string[];
  totalPaidBRL: number;
  totalPaidCount: number;
  totalEstimatedBRL: number;
  tripsWithFinanceCount: number;
  outOfTripPaidBRL: number;
  outOfTripEstimatedBRL: number;
  outOfTripExpenses: Expense[];
  perTripRows: GlobalTripFinanceRow[];
  byYear: BreakdownRow[];
  byCategory: BreakdownRow[];
  byPaymentMethod: BreakdownRow[];
  byDestination: BreakdownRow[];
}

export function computeGlobalFinanceSummary(
  trips: Trip[],
  expenses: Expense[],
  cities: City[],
  rateCache?: Record<string, ExchangeRateEntry>,
  yearFilter = '',
): GlobalFinanceSummary {
  const cityById = new Map(cities.map((c) => [c.id, c.nome]));

  const yearSet = new Set<string>();
  for (const exp of expenses) {
    const yr = exp.data?.slice(0, 4);
    if (yr && /^\d{4}$/.test(yr)) yearSet.add(yr);
  }
  for (const trip of trips) {
    if (trip.orcamento && trip.inicio) {
      const yr = trip.inicio.slice(0, 4);
      if (/^\d{4}$/.test(yr)) yearSet.add(yr);
    }
  }
  const availableYears = Array.from(yearSet).sort((a, b) => b.localeCompare(a));

  const filteredExpenses = yearFilter
    ? expenses.filter((e) => e.data?.startsWith(yearFilter))
    : expenses;

  const expByTrip = new Map<string, Expense[]>();
  const outOfTripExpenses: Expense[] = [];
  let totalPaidBRL = 0;
  let totalPaidCount = 0;
  let totalEstimatedBRL = 0;
  let outOfTripPaidBRL = 0;
  let outOfTripEstimatedBRL = 0;

  const yearMap = new Map<string, { pago: number; previsto: number }>();
  const catMap = new Map<string, { pago: number; previsto: number }>();
  const methodMap = new Map<string, { pago: number; previsto: number }>();
  const destMap = new Map<string, { pago: number; previsto: number }>();

  for (const exp of filteredExpenses) {
    if (exp.status === 'pago') {
      totalPaidBRL += exp.valorBRL;
      totalPaidCount += 1;
    } else {
      totalEstimatedBRL += exp.valorBRL;
    }

    if (exp.tripId) {
      const list = expByTrip.get(exp.tripId) ?? [];
      list.push(exp);
      expByTrip.set(exp.tripId, list);
    } else {
      outOfTripExpenses.push(exp);
      if (exp.status === 'pago') outOfTripPaidBRL += exp.valorBRL;
      else outOfTripEstimatedBRL += exp.valorBRL;
    }

    const yr = exp.data?.slice(0, 4);
    if (yr && /^\d{4}$/.test(yr)) {
      const yEntry = yearMap.get(yr) ?? { pago: 0, previsto: 0 };
      if (exp.status === 'pago') yEntry.pago += exp.valorBRL;
      else yEntry.previsto += exp.valorBRL;
      yearMap.set(yr, yEntry);
    }

    const cEntry = catMap.get(exp.categoria) ?? { pago: 0, previsto: 0 };
    if (exp.status === 'pago') cEntry.pago += exp.valorBRL;
    else cEntry.previsto += exp.valorBRL;
    catMap.set(exp.categoria, cEntry);

    if (exp.formaPagamento?.trim()) {
      const m = exp.formaPagamento.trim();
      const mEntry = methodMap.get(m) ?? { pago: 0, previsto: 0 };
      if (exp.status === 'pago') mEntry.pago += exp.valorBRL;
      else mEntry.previsto += exp.valorBRL;
      methodMap.set(m, mEntry);
    }

    if (exp.cityId) {
      const cityName = cityById.get(exp.cityId);
      if (cityName) {
        const dEntry = destMap.get(cityName) ?? { pago: 0, previsto: 0 };
        if (exp.status === 'pago') dEntry.pago += exp.valorBRL;
        else dEntry.previsto += exp.valorBRL;
        destMap.set(cityName, dEntry);
      }
    }
  }

  const perTripRows: GlobalTripFinanceRow[] = [];
  for (const trip of trips) {
    const tripExps = expByTrip.get(trip.id) ?? [];
    const matchesYear =
      !yearFilter ||
      tripExps.length > 0 ||
      Boolean(trip.orcamento && trip.inicio?.startsWith(yearFilter));

    if (!matchesYear) continue;
    if (!trip.orcamento && tripExps.length === 0) continue;

    const budgetBRL = trip.orcamento
      ? Number(convertMoneyToBRL(trip.orcamento, rateCache).valorBRL.toFixed(2))
      : null;

    let paid = 0;
    let estimated = 0;
    for (const e of tripExps) {
      if (e.status === 'pago') paid += e.valorBRL;
      else estimated += e.valorBRL;
    }
    paid = Number(paid.toFixed(2));
    estimated = Number(estimated.toFixed(2));

    const tripDays = getTripDurationDays(trip);
    const participants = Math.max(1, trip.participantes.length);

    perTripRows.push({
      trip,
      budgetBRL,
      paidBRL: paid,
      estimatedBRL: estimated,
      diffBRL: budgetBRL !== null ? Number((budgetBRL - paid).toFixed(2)) : null,
      perDayBRL: tripDays ? Number((paid / tripDays).toFixed(2)) : null,
      perPersonBRL: Number((paid / participants).toFixed(2)),
    });
  }

  perTripRows.sort((a, b) => {
    if (a.trip.inicio && b.trip.inicio) return b.trip.inicio.localeCompare(a.trip.inicio);
    if (a.trip.inicio) return -1;
    if (b.trip.inicio) return 1;
    return a.trip.nome.localeCompare(b.trip.nome, 'pt-BR');
  });

  const toBreakdown = (
    map: Map<string, { pago: number; previsto: number }>,
    sortByLabelAsc = false,
  ): BreakdownRow[] =>
    Array.from(map.entries())
      .map(([label, v]) => ({
        label,
        pago: Number(v.pago.toFixed(2)),
        previsto: Number(v.previsto.toFixed(2)),
        total: Number((v.pago + v.previsto).toFixed(2)),
      }))
      .sort((a, b) =>
        sortByLabelAsc ? a.label.localeCompare(b.label, 'pt-BR') : b.total - a.total,
      );

  return {
    availableYears,
    totalPaidBRL: Number(totalPaidBRL.toFixed(2)),
    totalPaidCount,
    totalEstimatedBRL: Number(totalEstimatedBRL.toFixed(2)),
    tripsWithFinanceCount: perTripRows.length,
    outOfTripPaidBRL: Number(outOfTripPaidBRL.toFixed(2)),
    outOfTripEstimatedBRL: Number(outOfTripEstimatedBRL.toFixed(2)),
    outOfTripExpenses: outOfTripExpenses.sort((a, b) => b.data.localeCompare(a.data)),
    perTripRows,
    byYear: toBreakdown(yearMap, true),
    byCategory: toBreakdown(catMap),
    byPaymentMethod: toBreakdown(methodMap),
    byDestination: toBreakdown(destMap),
  };
}
