import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import { seedTestFixtures } from '@/test/fixtures';
import {
  addTripDestination,
  createTrip,
  deleteTrip,
  deleteTripDestination,
  reorderTripDestination,
  restoreTripDestination,
  updateTrip,
  updateTripNotes,
  updateTripStatus,
} from '@/db/tripActions';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-trips-${crypto.randomUUID()}`);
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

describe('tripActions (CRUD, destinos sem duplicação e regra de status)', () => {
  it('cria, edita, atualiza observações e exclui viagem preservando cidades', async () => {
    const testDb = await makeSeededDb();

    const created = await createTrip(
      {
        nome: 'Patagônia 2027',
        status: 'planejamento',
        inicio: '2027-03-10',
        fim: '2027-03-20',
        interesses: ['Natureza', 'Trilhas'],
        caminhada: 'intensa',
        participantes: ['Viajante'],
        orcamentoValor: 8000,
        orcamentoMoeda: 'BRL',
        objetivos: 'Fazer trilhas em El Chaltén.',
      },
      testDb,
    );

    expect(created.orcamento?.valor).toBe(8000);

    const updated = await updateTrip(
      created.id,
      {
        nome: 'Patagônia Argentina',
        status: 'reservada',
        inicio: '2027-03-10',
        fim: '2027-03-20',
        interesses: ['Natureza'],
        caminhada: 'intensa',
        participantes: ['Viajante'],
      },
      testDb,
    );
    expect(updated?.nome).toBe('Patagônia Argentina');

    await updateTripNotes(created.id, 'Levar casaco corta-vento.', testDb);
    expect((await testDb.trips.get(created.id))?.notas).toBe('Levar casaco corta-vento.');

    const initialCitiesCount = await testDb.cities.count();
    await addTripDestination(
      { tripId: created.id, newCity: { countryIso2: 'AR', nome: 'El Chaltén' } },
      testDb,
    );
    expect(await testDb.cities.count()).toBe(initialCitiesCount + 1);

    await deleteTrip(created.id, testDb);
    expect(await testDb.trips.get(created.id)).toBeUndefined();
    expect(await testDb.cities.count()).toBe(initialCitiesCount + 1);
  });

  it('nunca altera Country.status ao concluir viagem, mas marca cidades dos destinos como visitadas (preservando explorado)', async () => {
    const testDb = await makeSeededDb();

    const beforeCountry = await testDb.countries.get('MX');
    expect(beforeCountry?.status).toBe('desejo');
    expect((await testDb.cities.get('city-cdmx'))?.status).toBe('desejo');

    // Adicionar Rio de Janeiro (já 'explorado') também como destino para garantir que não rebaixa
    await addTripDestination({ tripId: 'trip-mexico', cityId: 'city-rio' }, testDb);

    // Enquanto em planejamento, não deve promover a cidade
    expect((await testDb.cities.get('city-cdmx'))?.status).toBe('desejo');

    const { unvisitedCountries, promotedCitiesCount } = await updateTripStatus(
      'trip-mexico',
      'concluida',
      testDb,
    );

    const afterCountry = await testDb.countries.get('MX');
    expect(afterCountry?.status).toBe('desejo');
    expect(unvisitedCountries.map((c) => c.iso2)).toContain('MX');
    expect(promotedCitiesCount).toBe(1);
    expect((await testDb.cities.get('city-cdmx'))?.status).toBe('visitado');
    expect((await testDb.cities.get('city-rio'))?.status).toBe('explorado');

    // Adicionar novo destino a uma viagem já concluída também marca a cidade como visitada
    const destNew = await addTripDestination(
      { tripId: 'trip-mexico', newCity: { countryIso2: 'MX', nome: 'Oaxaca' } },
      testDb,
    );
    expect((await testDb.cities.get(destNew.cityId))?.status).toBe('visitado');
  });

  it('reaproveita cidade existente sem duplicar, reordena ↑↓ e suporta Desfazer na exclusão', async () => {
    const testDb = await makeSeededDb();

    const trip = await createTrip(
      {
        nome: 'Volta ao Equador',
        status: 'planejamento',
        interesses: [],
        caminhada: 'moderada',
        participantes: ['Viajante'],
      },
      testDb,
    );

    const citiesBefore = await testDb.cities.count();

    // Tenta cadastrar "quito" (minúsculo) no Equador -> deve reutilizar 'city-quito' sem duplicar
    const d1 = await addTripDestination(
      {
        tripId: trip.id,
        newCity: { countryIso2: 'EC', nome: 'quito' },
        inicio: '2027-05-01',
        fim: '2027-05-04',
      },
      testDb,
    );
    expect(d1.cityId).toBe('city-quito');
    expect(d1.noites).toBe(3);
    expect(await testDb.cities.count()).toBe(citiesBefore);

    const d2 = await addTripDestination(
      {
        tripId: trip.id,
        cityId: 'city-cuenca',
        inicio: '2027-05-04',
        fim: '2027-05-06',
      },
      testDb,
    );
    expect(d2.ordem).toBe(2);

    await reorderTripDestination(trip.id, d2.id, 'up', testDb);
    const reordered = await testDb.tripDestinations
      .where('tripId')
      .equals(trip.id)
      .sortBy('ordem');
    expect(reordered.map((d) => d.cityId)).toEqual(['city-cuenca', 'city-quito']);

    const removed = await deleteTripDestination(d2.id, testDb);
    expect(removed).not.toBeNull();
    expect(await testDb.tripDestinations.where('tripId').equals(trip.id).count()).toBe(1);

    await restoreTripDestination(removed!, testDb);
    expect(await testDb.tripDestinations.where('tripId').equals(trip.id).count()).toBe(2);
  });

  it('ao excluir viagem, limpa places.tripId/activityId, apaga previstos e desvincula gastos reais', async () => {
    const testDb = await makeSeededDb();

    const trip = await createTrip(
      {
        nome: 'Cascata Delete Teste',
        status: 'planejamento',
        inicio: '2027-04-01',
        fim: '2027-04-05',
        interesses: [],
        caminhada: 'leve',
        participantes: ['Eu'],
      },
      testDb,
    );

    const placeId = 'place-cascade-1';
    const actId = 'act-cascade-1';
    await testDb.places.put({
      id: placeId,
      nome: 'Mirante Teste',
      lat: -0.2,
      lon: -78.5,
      countryIso2: 'EC',
      cityId: 'city-quito',
      tripId: trip.id,
      activityId: actId,
      categoria: 'atracao',
      situacao: 'quero_conhecer',
      prioridade: 'alta',
      diasFecha: [],
      links: [],
      createdAt: '',
      updatedAt: '',
    });

    await testDb.activities.put({
      id: actId,
      tripId: trip.id,
      placeId,
      titulo: 'Visita ao Mirante',
      categoria: 'atracao',
      prioridade: 'alta',
      situacao: 'planejada',
      data: '2027-04-02',
      createdAt: '',
      updatedAt: '',
    });

    await testDb.expenses.bulkPut([
      {
        id: 'exp-prev-trip',
        tripId: trip.id,
        status: 'previsto',
        categoria: 'passeios',
        descricao: 'Ingresso previsto',
        valorOriginal: { valor: 100, moeda: 'BRL' },
        valorBRL: 100,
        data: '2027-04-02',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'exp-prev-act',
        origemActivityId: actId,
        status: 'previsto',
        categoria: 'passeios',
        descricao: 'Ingresso atividade previsto',
        valorOriginal: { valor: 50, moeda: 'BRL' },
        valorBRL: 50,
        data: '2027-04-02',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'exp-real-keep',
        tripId: trip.id,
        origemActivityId: actId,
        status: 'pago',
        categoria: 'alimentacao',
        descricao: 'Jantar já pago',
        valorOriginal: { valor: 80, moeda: 'BRL' },
        valorBRL: 80,
        data: '2027-04-02',
        createdAt: '',
        updatedAt: '',
      },
    ]);

    await deleteTrip(trip.id, testDb);

    expect(await testDb.trips.get(trip.id)).toBeUndefined();
    expect(await testDb.activities.get(actId)).toBeUndefined();

    const preservedPlace = await testDb.places.get(placeId);
    expect(preservedPlace).toBeDefined();
    expect(preservedPlace?.tripId).toBeUndefined();
    expect(preservedPlace?.activityId).toBeUndefined();

    expect(await testDb.expenses.get('exp-prev-trip')).toBeUndefined();
    expect(await testDb.expenses.get('exp-prev-act')).toBeUndefined();

    const keptReal = await testDb.expenses.get('exp-real-keep');
    expect(keptReal).toBeDefined();
    expect(keptReal?.tripId).toBeUndefined();
    expect(keptReal?.origemActivityId).toBeUndefined();
  });
});
