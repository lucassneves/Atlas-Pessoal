import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_HOME, TOTAL_SOVEREIGN_COUNTRIES } from '@/data/geoCatalog';
import { createDatabase, SCHEMA_VERSION, type AtlasPessoalDB } from '@/db/database';
import { ensureSeeded } from '@/db/seed';

const openedDbs: AtlasPessoalDB[] = [];

function makeTestDb(): AtlasPessoalDB {
  const testDb = createDatabase(`test-atlas-${crypto.randomUUID()}`);
  openedDbs.push(testDb);
  return testDb;
}

afterEach(async () => {
  while (openedDbs.length > 0) {
    const instance = openedDbs.pop();
    if (instance) {
      await instance.delete();
    }
  }
});

describe('AtlasPessoalDB e inicialização vazia', () => {
  it('popula apenas catálogo geográfico zerado (197 países, territórios, 27 estados BR, 4 nações UK) e settings neutro', async () => {
    const testDb = makeTestDb();
    await ensureSeeded(testDb);

    const allCountries = await testDb.countries.toArray();
    const sovereign = allCountries.filter((c) => !c.isTerritorio);
    const territories = allCountries.filter((c) => c.isTerritorio);
    const subdivisions = await testDb.subdivisions.toArray();
    const brStates = subdivisions.filter((s) => s.countryIso2 === 'BR');
    const ukNations = subdivisions.filter((s) => s.countryIso2 === 'GB');
    const settings = await testDb.settings.get('singleton');

    expect(sovereign).toHaveLength(TOTAL_SOVEREIGN_COUNTRIES);
    expect(territories.length).toBeGreaterThan(40);
    expect(brStates).toHaveLength(27);
    expect(ukNations).toHaveLength(4);
    expect(allCountries.every((c) => c.status === 'nao_visitado' && !c.visaBR)).toBe(true);
    expect(subdivisions.every((s) => s.status === 'nao_visitado')).toBe(true);

    expect(await testDb.trips.count()).toBe(0);
    expect(await testDb.cities.count()).toBe(0);
    expect(await testDb.places.count()).toBe(0);
    expect(await testDb.travelDocs.count()).toBe(0);
    expect(await testDb.expenses.count()).toBe(0);

    expect(settings?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(settings?.tema).toBe('auto');
    expect(settings?.casa).toEqual(DEFAULT_HOME);
  });

  it('é idempotente ao chamar ensureSeeded mais de uma vez', async () => {
    const testDb = makeTestDb();
    await ensureSeeded(testDb);
    await testDb.countries.update('BR', { status: 'explorado' });

    await ensureSeeded(testDb);
    const brazil = await testDb.countries.get('BR');
    expect(brazil?.status).toBe('explorado');
  });

  it('não cria tabelas de mergulho no schema Dexie', () => {
    const testDb = makeTestDb();
    const tableNames = testDb.tables.map((t) => t.name.toLowerCase());
    expect(tableNames.some((n) => n.includes('dive') || n.includes('mergulho'))).toBe(false);
  });
});
