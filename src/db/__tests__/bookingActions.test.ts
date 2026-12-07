import { afterEach, describe, expect, it } from 'vitest';
import {
  analyzeTripNightCoverage,
  buildConsolidatedBookings,
  calculateLodgingNights,
  calculateUncoveredTripNights,
  deleteLodging,
  deleteTransportLeg,
  doesLegCoverNight,
  removeTransitNight,
  restoreLodging,
  restoreTransitNight,
  restoreTransportLeg,
  saveLodging,
  saveTransitNights,
  saveTransportLeg,
} from '@/db/bookingActions';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import { seedTestFixtures } from '@/test/fixtures';
import type { Activity } from '@/types/models';
import { calculateFlightDurationMinutes } from '@/utils/format';

const openedDbs: AtlasPessoalDB[] = [];

function makeTestDb(): AtlasPessoalDB {
  const instance = createDatabase(`test-booking-${crypto.randomUUID()}`);
  openedDbs.push(instance);
  return instance;
}

afterEach(async () => {
  while (openedDbs.length > 0) {
    const db = openedDbs.pop();
    if (db) await db.delete();
  }
});

describe('bookingActions (Transporte, Hospedagem e Reservas)', () => {
  it('salva trecho com fusos, sincroniza Expense prevista -> paga, exclui e restaura com Undo', async () => {
    const db = makeTestDb();
    await seedTestFixtures(db);

    const leg = await saveTransportLeg(
      {
        tripId: 'trip-mexico',
        tipo: 'voo',
        companhia: 'Aeromexico',
        numero: 'AM 15',
        origem: { iata: 'GRU', nome: 'São Paulo', tz: 'America/Sao_Paulo' },
        destino: { iata: 'MEX', nome: 'Cidade do México', tz: 'America/Mexico_City' },
        partidaISO: '2026-10-10T10:00:00',
        chegadaISO: '2026-10-10T17:15:00',
        escalas: [{ iata: 'BOG', nome: 'Bogotá', duracaoMin: 90 }],
        localizador: 'am99x',
        situacao: 'reservada',
        valor: { valor: 500, moeda: 'USD' },
      },
      db,
    );

    expect(leg.localizador).toBe('AM99X');
    expect(
      calculateFlightDurationMinutes(
        leg.partidaISO,
        leg.origem.tz,
        leg.chegadaISO,
        leg.destino.tz,
      ),
    ).toBe(615);

    let linkedExpenses = await db.expenses
      .where('tripId')
      .equals('trip-mexico')
      .filter((e) => e.origemReservaId === leg.id)
      .toArray();
    expect(linkedExpenses).toHaveLength(1);
    expect(linkedExpenses[0]?.status).toBe('previsto');
    expect(linkedExpenses[0]?.valorBRL).toBeCloseTo(2808.2, 2);

    await saveTransportLeg(
      {
        id: leg.id,
        tripId: 'trip-mexico',
        tipo: 'voo',
        companhia: 'Aeromexico',
        numero: 'AM 15',
        origem: leg.origem,
        destino: leg.destino,
        partidaISO: leg.partidaISO,
        chegadaISO: leg.chegadaISO,
        situacao: 'confirmado_pago',
        valor: { valor: 520, moeda: 'USD' },
      },
      db,
    );

    linkedExpenses = await db.expenses
      .where('tripId')
      .equals('trip-mexico')
      .filter((e) => e.origemReservaId === leg.id)
      .toArray();
    expect(linkedExpenses[0]?.status).toBe('pago');

    // Criar outro trecho apenas previsto para testar Undo com exclusão da despesa prevista
    const leg2 = await saveTransportLeg(
      {
        tripId: 'trip-mexico',
        tipo: 'onibus',
        companhia: 'ADO',
        numero: '101',
        origem: { nome: 'Cidade do México', tz: 'America/Mexico_City' },
        destino: { nome: 'Puebla', tz: 'America/Mexico_City' },
        partidaISO: '2026-10-12T08:00:00',
        chegadaISO: '2026-10-12T10:15:00',
        situacao: 'reservada',
        valor: { valor: 150, moeda: 'BRL' },
      },
      db,
    );

    const snapshot = await deleteTransportLeg(leg2.id, db);
    expect(snapshot?.draftExpenses).toHaveLength(1);
    expect(await db.transportLegs.get(leg2.id)).toBeUndefined();

    await restoreTransportLeg(snapshot!, db);
    expect(await db.transportLegs.get(leg2.id)).toBeDefined();
    const restoredExp = await db.expenses
      .where('tripId')
      .equals('trip-mexico')
      .filter((e) => e.origemReservaId === leg2.id)
      .toArray();
    expect(restoredExp).toHaveLength(1);
  });

  it('calcula noites descobertas, salva hospedagem e sincroniza despesa com Undo', async () => {
    const db = makeTestDb();
    await seedTestFixtures(db);

    expect(calculateLodgingNights('2026-10-06T15:00:00', '2026-10-10T11:00:00')).toBe(4);

    const trip = (await db.trips.get('trip-equador-colombia'))!;
    const initialLodgings = await db.lodgings
      .where('tripId')
      .equals('trip-equador-colombia')
      .toArray();
    expect(calculateUncoveredTripNights(trip, initialLodgings)).toEqual([
      '2026-10-12',
      '2026-10-13',
      '2026-10-14',
      '2026-10-15',
    ]);

    const lodg = await saveLodging(
      {
        tripId: 'trip-equador-colombia',
        nome: 'Hotel Cuenca Centro',
        tipo: 'Hotel',
        cityId: 'city-cuenca',
        checkIn: '2026-10-12T14:00:00',
        checkOut: '2026-10-16T11:00:00',
        codigo: 'hcc-12',
        situacao: 'reservada',
        valor: { valor: 100, moeda: 'USD' },
      },
      db,
    );

    const afterLodgings = await db.lodgings
      .where('tripId')
      .equals('trip-equador-colombia')
      .toArray();
    expect(calculateUncoveredTripNights(trip, afterLodgings)).toEqual([]);

    const exp = await db.expenses
      .where('tripId')
      .equals('trip-equador-colombia')
      .filter((e) => e.origemReservaId === lodg.id)
      .toArray();
    expect(exp).toHaveLength(1);
    expect(exp[0]?.categoria).toBe('Hospedagem');
    expect(exp[0]?.status).toBe('previsto');

    const snapshot = await deleteLodging(lodg.id, db);
    expect(await db.lodgings.get(lodg.id)).toBeUndefined();
    await restoreLodging(snapshot!, db);
    expect(await db.lodgings.get(lodg.id)).toBeDefined();
  });

  it('consolida Reservas de Transporte, Hospedagem e Roteiro ignorando canceladas no total ativo', async () => {
    const db = makeTestDb();
    await seedTestFixtures(db);

    const tripId = 'trip-equador-colombia';
    await saveTransportLeg(
      {
        tripId,
        tipo: 'onibus',
        companhia: 'Ecuador Hop',
        numero: 'EH 02',
        origem: { nome: 'Quito', tz: 'America/Guayaquil' },
        destino: { nome: 'Baños', tz: 'America/Guayaquil' },
        partidaISO: '2026-10-12T07:00:00',
        chegadaISO: '2026-10-12T10:30:00',
        situacao: 'reservada',
        valor: { valor: 50, moeda: 'USD' },
      },
      db,
    );

    await saveLodging(
      {
        tripId,
        nome: 'Hotel Cancelado',
        checkIn: '2026-10-13T15:00:00',
        checkOut: '2026-10-14T11:00:00',
        situacao: 'cancelada',
        valor: { valor: 300, moeda: 'USD' },
      },
      db,
    );

    const reservedAct: Activity = {
      id: 'act-res-test',
      tripId,
      titulo: 'Tour Quilotoa',
      categoria: 'atracao',
      prioridade: 'alta',
      situacao: 'reservada',
      data: '2026-10-11',
      inicio: '08:00',
      createdAt: '2026-12-04T12:00:00.000Z',
      updatedAt: '2026-12-04T12:00:00.000Z',
    };

    const [legs, lodgings, settings] = await Promise.all([
      db.transportLegs.where('tripId').equals(tripId).toArray(),
      db.lodgings.where('tripId').equals(tripId).toArray(),
      db.settings.get('singleton'),
    ]);

    const { rows, totalActiveBRL } = buildConsolidatedBookings({
      legs,
      lodgings,
      activities: [reservedAct],
      rateCache: settings?.rateCache,
    });

    expect(rows.some((r) => r.sourceType === 'transporte' && r.title.includes('Avianca AV 146'))).toBe(true);
    expect(rows.some((r) => r.sourceType === 'hospedagem' && r.title === 'Hostel Centro Quito')).toBe(true);
    expect(rows.some((r) => r.sourceType === 'roteiro' && r.title === 'Tour Quilotoa')).toBe(true);
    // Cancelada não entra na soma ativa
    expect(totalActiveBRL).toBeCloseTo(50 * 5.6164, 2);
  });

  it('reconhece noites em trânsito via TransportLeg e registro manual com Undo', async () => {
    const db = makeTestDb();
    await seedTestFixtures(db);

    const trip = (await db.trips.get('trip-equador-colombia'))!;
    const initialLodgings = await db.lodgings
      .where('tripId')
      .equals('trip-equador-colombia')
      .toArray();
    const initialLegs = await db.transportLegs
      .where('tripId')
      .equals('trip-equador-colombia')
      .toArray();

    // AV 146 (06->07) sobrepõe hospedagem em Quito; AV 1607 (14->16) cobre 14 e 15 em trânsito;
    // AV 1604 (12->12) é no mesmo dia, então não cobre noite.
    expect(doesLegCoverNight(initialLegs[0]!, '2026-10-06')).toBe(true);
    expect(doesLegCoverNight(initialLegs[1]!, '2026-10-12')).toBe(false);
    expect(doesLegCoverNight(initialLegs[2]!, '2026-10-14')).toBe(true);
    expect(doesLegCoverNight(initialLegs[2]!, '2026-10-15')).toBe(true);

    const coverageWithLegs = analyzeTripNightCoverage(trip, initialLodgings, initialLegs);
    expect(coverageWithLegs.lodgingNights).toEqual([
      '2026-10-06',
      '2026-10-07',
      '2026-10-08',
      '2026-10-09',
      '2026-10-10',
      '2026-10-11',
    ]);
    expect(coverageWithLegs.transitNights.map((t) => t.dateISO)).toEqual([
      '2026-10-14',
      '2026-10-15',
    ]);
    expect(coverageWithLegs.uncoveredNights).toEqual(['2026-10-12', '2026-10-13']);
    expect(calculateUncoveredTripNights(trip, initialLodgings, initialLegs)).toEqual([
      '2026-10-12',
      '2026-10-13',
    ]);

    // Trecho cancelado não cobre noite
    await saveTransportLeg(
      {
        tripId: trip.id,
        tipo: 'onibus',
        companhia: 'Cancelada Bus',
        origem: { nome: 'Baños', tz: 'America/Guayaquil' },
        destino: { nome: 'Cuenca', tz: 'America/Guayaquil' },
        partidaISO: '2026-10-12T22:00:00',
        chegadaISO: '2026-10-13T06:00:00',
        situacao: 'cancelada',
      },
      db,
    );
    const legsWithCancelled = await db.transportLegs.where('tripId').equals(trip.id).toArray();
    expect(calculateUncoveredTripNights(trip, initialLodgings, legsWithCancelled)).toEqual([
      '2026-10-12',
      '2026-10-13',
    ]);

    // Registro manual de múltiplas noites (ex.: viagem de carro / ônibus noturno)
    await saveTransitNights(
      {
        tripId: trip.id,
        data: '2026-10-12',
        noites: 2,
        meio: 'carro',
        nota: 'Estrada pelos Andes',
      },
      db,
    );
    const updatedTrip = (await db.trips.get(trip.id))!;
    const fullCoverage = analyzeTripNightCoverage(updatedTrip, initialLodgings, legsWithCancelled);
    expect(fullCoverage.uncoveredNights).toEqual([]);
    expect(fullCoverage.transitNights.map((t) => t.source)).toEqual([
      'manual',
      'manual',
      'transporte',
      'transporte',
    ]);

    const removed = await removeTransitNight(trip.id, '2026-10-12', db);
    expect(removed?.meio).toBe('carro');
    expect(
      calculateUncoveredTripNights((await db.trips.get(trip.id))!, initialLodgings, legsWithCancelled),
    ).toEqual(['2026-10-12']);

    await restoreTransitNight(trip.id, removed!, db);
    expect(
      calculateUncoveredTripNights((await db.trips.get(trip.id))!, initialLodgings, legsWithCancelled),
    ).toEqual([]);
  });
});
