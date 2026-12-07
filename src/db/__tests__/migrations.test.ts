import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, SCHEMA_VERSION, type AtlasPessoalDB } from '@/db/database';

const V1_RAW_STORES = {
  countries: 'iso2, status, continente, isTerritorio, nome',
  subdivisions: 'id, countryIso2, tipo, status, nome',
  cities: 'id, countryIso2, subdivisionId, status, nome',
  trips: 'id, status, inicio, fim, nome',
  tripDestinations: 'id, tripId, cityId, ordem',
  places: 'id, countryIso2, cityId, tripId, situacao, categoria, isCasa',
  activities: 'id, tripId, placeId, cityId, data, situacao',
  transportLegs: 'id, tripId, tipo, partidaISO, situacao',
  lodgings: 'id, tripId, cityId, checkIn, checkOut, situacao',
  travelDocs: 'id, escopo, tripId, tipo, situacao, validade',
  tasks: 'id, tripId, feita, prioridade, prazo',
  packingItems: 'id, tripId, categoria, ok',
  practicalInfos: 'id, tripId, categoria, countryIso2',
  expenses: 'id, tripId, cityId, status, categoria, data, origemPlaceId, origemActivityId',
  budgetLines: 'id, tripId, categoria, cityId',
  memories: 'id, tripId, placeId, data, favorita',
  wishes: 'id, countryIso2, cityId, prioridade',
  routeLines: 'id, tripId, data',
  settings: 'id',
};

const dbsToDelete: string[] = [];

afterEach(async () => {
  while (dbsToDelete.length > 0) {
    const name = dbsToDelete.pop();
    if (name) await Dexie.delete(name);
  }
});

describe('IndexedDB migrations (v1 -> v2)', () => {
  it('migra banco v1 para v2 preservando registros, atualizando schemaVersion e habilitando índices compostos', async () => {
    const dbName = `test-mig-${crypto.randomUUID()}`;
    dbsToDelete.push(dbName);

    const legacyDb = new Dexie(dbName);
    legacyDb.version(1).stores(V1_RAW_STORES);
    await legacyDb.open();

    await legacyDb.table('settings').put({
      id: 'singleton',
      casa: { lat: -23.55, lon: -46.63, nome: 'São Paulo' },
      moedaBase: 'BRL',
      tema: 'auto',
      rateCache: {},
      schemaVersion: 1,
      limiteDiaCargaH: 10,
      raioSugestaoKm: 3,
      modoEmViagem: 'auto',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await legacyDb.table('trips').put({
      id: 'trip-v1',
      nome: 'Viagem v1',
      status: 'planejamento',
      inicio: '2026-08-01',
      fim: '2026-08-05',
      interesses: [],
      caminhada: 'moderada',
      participantes: ['Eu'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await legacyDb.table('tripDestinations').bulkPut([
      { id: 'td-2', tripId: 'trip-v1', cityId: 'c-2', ordem: 2, createdAt: '', updatedAt: '' },
      { id: 'td-1', tripId: 'trip-v1', cityId: 'c-1', ordem: 1, createdAt: '', updatedAt: '' },
    ]);

    await legacyDb.table('activities').bulkPut([
      {
        id: 'act-day2',
        tripId: 'trip-v1',
        titulo: 'Museu Dia 2',
        categoria: 'museu',
        prioridade: 'alta',
        situacao: 'planejada',
        data: '2026-08-02',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'act-day1',
        tripId: 'trip-v1',
        titulo: 'Parque Dia 1',
        categoria: 'parque',
        prioridade: 'media',
        situacao: 'planejada',
        data: '2026-08-01',
        createdAt: '',
        updatedAt: '',
      },
    ]);

    await legacyDb.table('expenses').put({
      id: 'exp-1',
      tripId: 'trip-v1',
      status: 'previsto',
      categoria: 'alimentacao',
      descricao: 'Almoço',
      valorOriginal: { valor: 50, moeda: 'BRL' },
      valorBRL: 50,
      data: '2026-08-01',
      createdAt: '',
      updatedAt: '',
    });

    legacyDb.close();

    const migratedDb: AtlasPessoalDB = createDatabase(dbName);
    await migratedDb.open();

    expect(migratedDb.verno).toBe(SCHEMA_VERSION);
    expect((await migratedDb.trips.get('trip-v1'))?.nome).toBe('Viagem v1');
    expect((await migratedDb.settings.get('singleton'))?.schemaVersion).toBe(SCHEMA_VERSION);

    const orderedDest = await migratedDb.tripDestinations
      .where('[tripId+ordem]')
      .between(['trip-v1', Dexie.minKey], ['trip-v1', Dexie.maxKey])
      .toArray();
    expect(orderedDest.map((d) => d.id)).toEqual(['td-1', 'td-2']);

    const day1Activities = await migratedDb.activities
      .where('[tripId+data]')
      .equals(['trip-v1', '2026-08-01'])
      .toArray();
    expect(day1Activities.map((a) => a.id)).toEqual(['act-day1']);

    const day1Expenses = await migratedDb.expenses
      .where('[tripId+data]')
      .equals(['trip-v1', '2026-08-01'])
      .toArray();
    expect(day1Expenses.map((e) => e.id)).toEqual(['exp-1']);

    migratedDb.close();
  });
});
