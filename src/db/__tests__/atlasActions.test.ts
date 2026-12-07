import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  addCountryWish,
  createCity,
  deleteCity,
  promoteCitiesToVisited,
  restoreCity,
  syncVisitedCitiesFromCompletedTripsAndPlaces,
  updateCityStatus,
  updateCountryStatus,
  updateCountryVisaRule,
  updateSubdivisionStatus,
} from '@/db/atlasActions';
import { seedTestFixtures } from '@/test/fixtures';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-atlas-actions-${crypto.randomUUID()}`);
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

describe('atlasActions (CRUD e Desfazer)', () => {
  it('atualiza status do país e permite restaurar com o valor anterior', async () => {
    const testDb = await makeSeededDb();

    const result = await updateCountryStatus('AO', 'desejo', testDb);
    expect(result).toEqual({ previousStatus: 'nao_visitado', countryName: 'Angola' });
    expect((await testDb.countries.get('AO'))?.status).toBe('desejo');

    await updateCountryStatus('AO', result!.previousStatus, testDb);
    expect((await testDb.countries.get('AO'))?.status).toBe('nao_visitado');
  });

  it('atualiza status de subdivisão do Brasil e Reino Unido', async () => {
    const testDb = await makeSeededDb();

    const res = await updateSubdivisionStatus('BR-CE', 'visitado', testDb);
    expect(res?.subdivisionName).toBe('Ceará');
    expect((await testDb.subdivisions.get('BR-CE'))?.status).toBe('visitado');

    await updateSubdivisionStatus('GB-SCT', 'desejo', testDb);
    expect((await testDb.subdivisions.get('GB-SCT'))?.status).toBe('desejo');
  });

  it('salva regra de visto, cria cidade e registra desejo de país', async () => {
    const testDb = await makeSeededDb();

    const ok = await updateCountryVisaRule(
      'MX',
      {
        countryIso2: 'MX',
        semVisto: false,
        requisitos: ['Visto eletrônico (SAE)'],
        permanenciaDias: 180,
        fonte: 'Embaixada do México',
        conferidoEm: '2026-12-06',
      },
      testDb,
    );
    expect(ok).toBe(true);
    expect((await testDb.countries.get('MX'))?.visaBR?.requisitos).toContain(
      'Visto eletrônico (SAE)',
    );

    const city = await createCity(
      {
        countryIso2: 'BR',
        subdivisionId: 'BR-CE',
        nome: 'Fortaleza',
        tipo: 'Cidade',
        status: 'visitado',
        lat: -3.7319,
        lon: -38.5267,
      },
      testDb,
    );
    expect((await testDb.cities.get(city.id))?.nome).toBe('Fortaleza');

    const wish = await addCountryWish(
      {
        countryIso2: 'JP',
        titulo: 'Cerejeiras em Kyoto',
        prioridade: 'alta',
      },
      testDb,
    );
    expect((await testDb.wishes.get(wish.id))?.titulo).toBe('Cerejeiras em Kyoto');
  });

  it('atualiza status de cidade manualmente, promove cidades preservando "explorado" e sincroniza viagens concluídas/locais visitados', async () => {
    const testDb = await makeSeededDb();

    // Edição manual de status da cidade
    const manualRes = await updateCityStatus('city-cdmx', 'desejo', testDb);
    expect(manualRes).toEqual({ previousStatus: 'desejo', cityName: 'Cidade do México' });
    await updateCityStatus('city-cdmx', 'visitado', testDb);
    expect((await testDb.cities.get('city-cdmx'))?.status).toBe('visitado');

    // promoteCitiesToVisited preserva 'explorado' (city-rio) e promove 'nao_visitado'/'desejo'
    const c1 = await createCity(
      { countryIso2: 'BR', nome: 'Foz do Iguaçu', tipo: 'Cidade', status: 'nao_visitado' },
      testDb,
    );
    const c2 = await createCity(
      { countryIso2: 'BR', nome: 'Gramado', tipo: 'Cidade', status: 'desejo' },
      testDb,
    );
    const promoted = await promoteCitiesToVisited(['city-rio', c1.id, c2.id], testDb);
    expect(promoted).toBe(2);
    expect((await testDb.cities.get('city-rio'))?.status).toBe('explorado');
    expect((await testDb.cities.get(c1.id))?.status).toBe('visitado');
    expect((await testDb.cities.get(c2.id))?.status).toBe('visitado');

    // Rebaixando manualmente uma cidade e usando syncVisitedCitiesFromCompletedTripsAndPlaces
    await updateCityStatus('city-cdmx', 'desejo', testDb);
    await testDb.trips.update('trip-mexico', { status: 'concluida' });
    const c3 = await createCity(
      { countryIso2: 'BR', nome: 'Bonito', tipo: 'Cidade', status: 'nao_visitado' },
      testDb,
    );
    await testDb.places.add({
      id: 'place-bonito-visitado',
      nome: 'Gruta do Lago Azul',
      lat: -21.14,
      lon: -56.59,
      countryIso2: 'BR',
      cityId: c3.id,
      categoria: 'parque_natureza',
      situacao: 'visitado',
      prioridade: 'imperdivel',
      diasFecha: [],
      links: [],
      createdAt: '',
      updatedAt: '',
    });

    const syncedCount = await syncVisitedCitiesFromCompletedTripsAndPlaces(testDb);
    expect(syncedCount).toBe(2);
    expect((await testDb.cities.get('city-cdmx'))?.status).toBe('visitado');
    expect((await testDb.cities.get(c3.id))?.status).toBe('visitado');
  });

  it('exclui cidade desvinculando tabelas relacionadas, reindexa destinos e restaura tudo com restoreCity', async () => {
    const testDb = await makeSeededDb();

    expect(await deleteCity('city-inexistente', testDb)).toBeNull();

    const targetCity = await createCity(
      { countryIso2: 'BR', subdivisionId: 'BR-MG', nome: 'Ouro Preto', tipo: 'Cidade', status: 'desejo' },
      testDb,
    );
    const otherCityA = await createCity(
      { countryIso2: 'BR', nome: 'Belo Horizonte', tipo: 'Cidade', status: 'visitado' },
      testDb,
    );
    const otherCityC = await createCity(
      { countryIso2: 'BR', nome: 'Tiradentes', tipo: 'Cidade', status: 'desejo' },
      testDb,
    );

    const now = '2026-12-07T00:00:00.000Z';
    await testDb.trips.add({
      id: 'trip-mg',
      nome: 'Circuito Histórico MG',
      inicio: '2027-01-10',
      fim: '2027-01-15',
      status: 'planejamento',
      interesses: [],
      caminhada: 'moderada',
      participantes: ['Lucas'],
      createdAt: now,
      updatedAt: now,
    });
    await testDb.tripDestinations.bulkAdd([
      { id: 'dest-mg-1', tripId: 'trip-mg', cityId: otherCityA.id, ordem: 1, createdAt: now, updatedAt: now },
      { id: 'dest-mg-2', tripId: 'trip-mg', cityId: targetCity.id, ordem: 2, createdAt: now, updatedAt: now },
      { id: 'dest-mg-3', tripId: 'trip-mg', cityId: otherCityC.id, ordem: 3, createdAt: now, updatedAt: now },
    ]);
    await testDb.places.add({
      id: 'place-op',
      nome: 'Igreja São Francisco',
      lat: -20.385,
      lon: -43.503,
      countryIso2: 'BR',
      cityId: targetCity.id,
      categoria: 'museu',
      situacao: 'quero_conhecer',
      prioridade: 'imperdivel',
      diasFecha: [],
      links: [],
      createdAt: now,
      updatedAt: now,
    });
    await testDb.activities.add({
      id: 'act-op',
      tripId: 'trip-mg',
      cityId: targetCity.id,
      titulo: 'Tour barroco',
      categoria: 'atracao',
      prioridade: 'alta',
      data: '2027-01-11',
      situacao: 'planejada',
      createdAt: now,
      updatedAt: now,
    });
    await testDb.lodgings.add({
      id: 'lodge-op',
      tripId: 'trip-mg',
      cityId: targetCity.id,
      nome: 'Pousada Centro',
      checkIn: '2027-01-11',
      checkOut: '2027-01-13',
      situacao: 'reservada',
      createdAt: now,
      updatedAt: now,
    });
    await testDb.expenses.add({
      id: 'exp-op',
      tripId: 'trip-mg',
      cityId: targetCity.id,
      descricao: 'Ingresso museu',
      categoria: 'passeio_ingresso',
      valorOriginal: { valor: 40, moeda: 'BRL' },
      valorBRL: 40,
      status: 'previsto',
      data: '2027-01-11',
      createdAt: now,
      updatedAt: now,
    });
    await testDb.budgetLines.add({
      id: 'budget-op',
      tripId: 'trip-mg',
      cityId: targetCity.id,
      categoria: 'hospedagem',
      orcado: 600,
      createdAt: now,
      updatedAt: now,
    });
    await testDb.wishes.add({
      id: 'wish-op',
      countryIso2: 'BR',
      cityId: targetCity.id,
      titulo: 'Conhecer Ouro Preto no inverno',
      prioridade: 'alta',
      createdAt: now,
      updatedAt: now,
    });

    const snapshot = await deleteCity(targetCity.id, testDb);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.deletedDestinations.map((d) => d.id)).toEqual(['dest-mg-2']);

    expect(await testDb.cities.get(targetCity.id)).toBeUndefined();
    expect(await testDb.tripDestinations.get('dest-mg-2')).toBeUndefined();

    const remainingDests = await testDb.tripDestinations
      .where('tripId')
      .equals('trip-mg')
      .sortBy('ordem');
    expect(remainingDests.map((d) => ({ id: d.id, ordem: d.ordem }))).toEqual([
      { id: 'dest-mg-1', ordem: 1 },
      { id: 'dest-mg-3', ordem: 2 },
    ]);

    expect((await testDb.places.get('place-op'))?.cityId).toBeUndefined();
    expect((await testDb.activities.get('act-op'))?.cityId).toBeUndefined();
    expect((await testDb.lodgings.get('lodge-op'))?.cityId).toBeUndefined();
    expect((await testDb.expenses.get('exp-op'))?.cityId).toBeUndefined();
    expect((await testDb.budgetLines.get('budget-op'))?.cityId).toBeUndefined();
    expect((await testDb.wishes.get('wish-op'))?.cityId).toBeUndefined();

    await restoreCity(snapshot!, testDb);

    expect((await testDb.cities.get(targetCity.id))?.nome).toBe('Ouro Preto');
    const restoredDests = await testDb.tripDestinations
      .where('tripId')
      .equals('trip-mg')
      .sortBy('ordem');
    expect(restoredDests.map((d) => ({ id: d.id, ordem: d.ordem }))).toEqual([
      { id: 'dest-mg-1', ordem: 1 },
      { id: 'dest-mg-2', ordem: 2 },
      { id: 'dest-mg-3', ordem: 3 },
    ]);
    expect((await testDb.places.get('place-op'))?.cityId).toBe(targetCity.id);
    expect((await testDb.activities.get('act-op'))?.cityId).toBe(targetCity.id);
    expect((await testDb.lodgings.get('lodge-op'))?.cityId).toBe(targetCity.id);
    expect((await testDb.expenses.get('exp-op'))?.cityId).toBe(targetCity.id);
    expect((await testDb.budgetLines.get('budget-op'))?.cityId).toBe(targetCity.id);
    expect((await testDb.wishes.get('wish-op'))?.cityId).toBe(targetCity.id);
  });
});
