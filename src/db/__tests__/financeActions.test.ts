import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  computeGlobalFinanceSummary,
  computeTripFinanceSummary,
  deleteBudgetLine,
  deleteExpense,
  getExpenseCategories,
  getPaymentMethods,
  markExpenseAsPaid,
  restoreBudgetLine,
  restoreExpense,
  saveBudgetLine,
  saveExpense,
  saveFinanceLists,
} from '@/db/financeActions';
import { seedTestFixtures } from '@/test/fixtures';
import { convertBRLToCurrency, convertMoneyToBRL } from '@/utils/currency';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-fin-${crypto.randomUUID()}`);
  dbs.push(testDb);
  await seedTestFixtures(testDb);
  return testDb;
}

afterEach(async () => {
  while (dbs.length > 0) {
    const instance = dbs.pop();
    if (instance) await instance.delete();
  }
});

describe('financeActions e currency utils', () => {
  it('converte com taxa em cache e permite sobrescrita manual, markExpenseAsPaid e Undo', async () => {
    const testDb = await makeSeededDb();

    const manualConv = convertMoneyToBRL({ valor: 100, moeda: 'USD' }, undefined, 5.8);
    expect(manualConv.valorBRL).toBe(580);
    expect(manualConv.taxa?.fonte).toBe('Cotação manual');

    expect(convertBRLToCurrency(561.64, 'USD', { USD: { taxaBRL: 5.6164, data: '2026-12-04', fonte: 'API' } })).toBe(100);

    const created = await saveExpense(
      {
        tripId: 'trip-equador-colombia',
        cityId: 'city-quito',
        descricao: 'Tour Cotopaxi',
        categoria: 'Passeios',
        data: '2026-10-10',
        valorOriginal: { valor: 50, moeda: 'USD' },
        manualRate: 5.5,
        status: 'previsto',
      },
      testDb,
    );

    expect(created.valorBRL).toBe(275);
    expect(created.taxa?.fonte).toBe('Cotação manual');

    const paid = await markExpenseAsPaid(
      created.id,
      {
        realValorOriginal: 55,
        realMoeda: 'USD',
        manualRate: 5.6,
        formaPagamento: 'Cartão internacional (Wise/Nomad)',
      },
      testDb,
    );

    expect(paid?.status).toBe('pago');
    expect(paid?.valorBRL).toBeCloseTo(308, 2);
    expect(paid?.formaPagamento).toBe('Cartão internacional (Wise/Nomad)');

    const snapshot = await deleteExpense(created.id, testDb);
    expect(await testDb.expenses.get(created.id)).toBeUndefined();
    await restoreExpense(snapshot!, testDb);
    expect((await testDb.expenses.get(created.id))?.status).toBe('pago');
  });

  it('gerencia BudgetLine, listas customizadas e calcula resumos da viagem e global', async () => {
    const testDb = await makeSeededDb();

    await saveFinanceLists(['Passeios', 'Fotos'], ['Pix', 'Dinheiro'], testDb);
    const settings = await testDb.settings.get('singleton');
    expect(getExpenseCategories(settings)).toEqual(['Passeios', 'Fotos']);
    expect(getPaymentMethods(settings)).toEqual(['Pix', 'Dinheiro']);

    const line = await saveBudgetLine(
      {
        tripId: 'trip-equador-colombia',
        categoria: 'Ingressos',
        cityId: 'city-quito',
        orcado: 200,
        reserva: 50,
      },
      testDb,
    );

    await saveExpense(
      {
        tripId: 'trip-equador-colombia',
        cityId: 'city-quito',
        descricao: 'Jantar Quito',
        categoria: 'Alimentação',
        formaPagamento: 'Pix',
        data: '2026-10-08',
        valorOriginal: { valor: 100, moeda: 'BRL' },
        status: 'pago',
      },
      testDb,
    );

    await saveExpense(
      {
        descricao: 'Taxa de emissão passaporte',
        categoria: 'Documentos',
        formaPagamento: 'Pix',
        data: '2026-09-01',
        valorOriginal: { valor: 257.25, moeda: 'BRL' },
        status: 'pago',
      },
      testDb,
    );

    const [trip, trips, allExpenses, tripExpenses, budgetLines, cities] = await Promise.all([
      testDb.trips.get('trip-equador-colombia'),
      testDb.trips.toArray(),
      testDb.expenses.toArray(),
      testDb.expenses.where('tripId').equals('trip-equador-colombia').toArray(),
      testDb.budgetLines.where('tripId').equals('trip-equador-colombia').toArray(),
      testDb.cities.toArray(),
    ]);

    const tripSummary = computeTripFinanceSummary(
      trip!,
      tripExpenses,
      budgetLines,
      cities,
      settings?.rateCache,
    );

    expect(tripSummary.paidBRL).toBe(100);
    expect(tripSummary.estimatedBRL).toBeCloseTo(133.74, 2);
    expect(tripSummary.tripDays).toBe(11);
    expect(tripSummary.participantsCount).toBe(2);
    expect(tripSummary.byCity[0]?.label).toBe('Quito');
    expect(tripSummary.categoryComparison.find((c) => c.categoria === 'Ingressos')?.orcado).toBe(250);

    const globalSummary = computeGlobalFinanceSummary(
      trips,
      allExpenses,
      cities,
      settings?.rateCache,
      '2026',
    );
    expect(globalSummary.totalPaidBRL).toBeCloseTo(357.25, 2);
    expect(globalSummary.outOfTripPaidBRL).toBeCloseTo(257.25, 2);

    const lineSnap = await deleteBudgetLine(line.id, testDb);
    expect(await testDb.budgetLines.get(line.id)).toBeUndefined();
    await restoreBudgetLine(lineSnap!, testDb);
    expect(await testDb.budgetLines.get(line.id)).toBeDefined();
  });
});
