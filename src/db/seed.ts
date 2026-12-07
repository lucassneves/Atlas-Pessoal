import {
  BRAZIL_STATES,
  DEFAULT_HOME,
  UK_NATIONS,
  buildCountriesCatalog,
} from '@/data/geoCatalog';
import { db, SCHEMA_VERSION, type AtlasPessoalDB } from '@/db/database';
import type { Country, Settings, Subdivision } from '@/types/models';

export function buildInitialCountries(now = new Date().toISOString()): Country[] {
  return buildCountriesCatalog().map((entry) => ({
    iso2: entry.iso2,
    nome: entry.nome,
    regiao: entry.regiao,
    continente: entry.continente,
    isTerritorio: entry.isTerritorio,
    status: 'nao_visitado',
    createdAt: now,
    updatedAt: now,
  }));
}

export function buildInitialSubdivisions(now = new Date().toISOString()): Subdivision[] {
  return [...BRAZIL_STATES, ...UK_NATIONS].map((s) => ({
    ...s,
    status: 'nao_visitado',
    createdAt: now,
    updatedAt: now,
  }));
}

export function buildDefaultSettings(now = new Date().toISOString()): Settings {
  return {
    id: 'singleton',
    casa: { ...DEFAULT_HOME },
    moedaBase: 'BRL',
    tema: 'auto',
    rateCache: {},
    schemaVersion: SCHEMA_VERSION,
    limiteDiaCargaH: 10,
    raioSugestaoKm: 3,
    modoEmViagem: 'auto',
    createdAt: now,
    updatedAt: now,
  };
}

export async function seedDatabase(database: AtlasPessoalDB = db): Promise<void> {
  const now = new Date().toISOString();
  const countries = buildInitialCountries(now);
  const subdivisions = buildInitialSubdivisions(now);
  const settings = buildDefaultSettings(now);

  await database.transaction(
    'rw',
    [database.countries, database.subdivisions, database.settings],
    async () => {
      await database.countries.bulkPut(countries);
      await database.subdivisions.bulkPut(subdivisions);
      await database.settings.put(settings);
    },
  );
}

export async function ensureSeeded(database: AtlasPessoalDB = db): Promise<void> {
  const [countryCount, settingsRow] = await Promise.all([
    database.countries.count(),
    database.settings.get('singleton'),
  ]);

  if (countryCount === 0 || !settingsRow) {
    await seedDatabase(database);
  }
}
