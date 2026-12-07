import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  buildTripTimeline,
  deleteMemory,
  restoreMemory,
  saveMemory,
  saveTripReview,
  toggleMemoryFavorite,
} from '@/db/diaryActions';
import { seedTestFixtures } from '@/test/fixtures';
import {
  buildWishComparisonRows,
  deleteWish,
  restoreWish,
  saveWish,
} from '@/db/wishActions';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-diary-wish-${crypto.randomUUID()}`);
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

describe('diaryActions e wishActions', () => {
  it('cria/edita memória, valida URL externa (sem upload), alterna favorita e suporta Undo', async () => {
    const testDb = await makeSeededDb();

    await expect(
      saveMemory(
        {
          titulo: 'Foto inválida',
          texto: 'Tentativa base64',
          data: '2026-10-07',
          tags: [],
          favorita: false,
          linkFotos: 'data:image/png;base64,abc',
        },
        testDb,
      ),
    ).rejects.toThrow(/https?:\/\//i);

    const mem = await saveMemory(
      {
        tripId: 'trip-equador-colombia',
        placeId: 'place-teleferico-quito',
        titulo: 'Vista do vulcão Pichincha',
        texto: 'Subida no teleférico com nuvens abrindo no fim da tarde.',
        data: '2026-10-07',
        categoria: 'Paisagem',
        tags: ['andes', 'mirante'],
        favorita: false,
        linkFotos: 'https://photos.app.goo.gl/exemplo',
      },
      testDb,
    );

    await toggleMemoryFavorite(mem.id, true, testDb);
    expect((await testDb.memories.get(mem.id))?.favorita).toBe(true);

    await saveTripReview(
      'trip-equador-colombia',
      {
        avaliacaoEstrelas: 5,
        avaliacaoTexto: 'Roteiro fantástico!',
        lugaresPreferidosIds: ['place-teleferico-quito'],
      },
      testDb,
    );
    const updatedTrip = await testDb.trips.get('trip-equador-colombia');
    expect(updatedTrip?.avaliacaoEstrelas).toBe(5);
    expect(updatedTrip?.lugaresPreferidosIds).toEqual(['place-teleferico-quito']);

    const [destinations, activities, memories, cities] = await Promise.all([
      testDb.tripDestinations.where('tripId').equals('trip-equador-colombia').toArray(),
      testDb.activities.where('tripId').equals('trip-equador-colombia').toArray(),
      testDb.memories.where('tripId').equals('trip-equador-colombia').toArray(),
      testDb.cities.toArray(),
    ]);
    const timeline = buildTripTimeline(updatedTrip!, destinations, activities, memories, cities);
    expect(timeline.some((t) => t.kind === 'memory' && t.title === 'Vista do vulcão Pichincha')).toBe(
      true,
    );

    const snap = await deleteMemory(mem.id, testDb);
    expect(await testDb.memories.get(mem.id)).toBeUndefined();
    await restoreMemory(snap!, testDb);
    expect(await testDb.memories.get(mem.id)).toBeDefined();
  });

  it('salva desejo sincronizando país não visitado para desejo sem sobrescrever visitados', async () => {
    const testDb = await makeSeededDb();

    // Angola (AO) começa não_visitado; Japão (JP) começa desejo; Equador (EC) começa visitado
    const wishAngola = await saveWish(
      {
        titulo: 'Deserto do Namibe e Luanda',
        countryIso2: 'AO',
        prioridade: 'alta',
        epoca: 'Maio–Setembro',
        custoEstimado: { valor: 2000, moeda: 'USD' },
        motivo: 'Costa africana e paisagens.',
        syncCountryWish: true,
      },
      testDb,
    );

    expect((await testDb.countries.get('AO'))?.status).toBe('desejo');

    // Equador já é visitado: não pode retroceder para desejo
    await saveWish(
      {
        titulo: 'Galápagos',
        countryIso2: 'EC',
        prioridade: 'media',
        epoca: 'Junho–Setembro',
        syncCountryWish: true,
      },
      testDb,
    );
    expect((await testDb.countries.get('EC'))?.status).toBe('visitado');

    const [allWishes, countries, cities, settings] = await Promise.all([
      testDb.wishes.toArray(),
      testDb.countries.toArray(),
      testDb.cities.toArray(),
      testDb.settings.get('singleton'),
    ]);
    const rows = buildWishComparisonRows(allWishes, countries, cities, settings?.rateCache);
    const angolaRow = rows.find((r) => r.wish.id === wishAngola.id);
    expect(angolaRow?.countryName).toBe('Angola');
    expect(angolaRow?.estimatedBRL).toBeCloseTo(11232.8, 1);

    const snap = await deleteWish(wishAngola.id, testDb);
    expect(await testDb.wishes.get(wishAngola.id)).toBeUndefined();
    await restoreWish(snap!, testDb);
    expect(await testDb.wishes.get(wishAngola.id)).toBeDefined();
  });
});
