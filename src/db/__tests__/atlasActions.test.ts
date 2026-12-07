import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  addCountryWish,
  createCity,
  promoteCitiesToVisited,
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
});
