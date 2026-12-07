import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  addCountryWish,
  createCity,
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
});
