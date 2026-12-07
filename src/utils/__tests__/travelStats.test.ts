import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import { seedTestFixtures } from '@/test/fixtures';
import type { Trip } from '@/types/models';
import { searchAtlasRecords } from '@/utils/globalSearch';
import { findNextUpcomingActivity, resolveActiveOnTrip } from '@/utils/onTripMode';
import { computeTravelStats } from '@/utils/travelStats';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const instance = createDatabase(`test-stats-${crypto.randomUUID()}`);
  dbs.push(instance);
  await seedTestFixtures(instance);
  return instance;
}

afterEach(async () => {
  while (dbs.length > 0) {
    const db = dbs.pop();
    if (db) await db.delete();
  }
});

describe('travelStats, globalSearch e onTripMode', () => {
  it('calcula estatísticas, conquistas, linha do tempo e busca global sem acento', async () => {
    const testDb = await makeSeededDb();
    const [countries, subdivisions, cities, trips, destinations, places, docs, tasks, memories, wishes] =
      await Promise.all([
        testDb.countries.toArray(),
        testDb.subdivisions.toArray(),
        testDb.cities.toArray(),
        testDb.trips.toArray(),
        testDb.tripDestinations.toArray(),
        testDb.places.toArray(),
        testDb.travelDocs.toArray(),
        testDb.tasks.toArray(),
        testDb.memories.toArray(),
        testDb.wishes.toArray(),
      ]);

    const stats = computeTravelStats({
      countries,
      subdivisions,
      cities,
      trips,
      destinations,
      places,
      homeCoords: { lat: -22.9068, lon: -43.1729 },
    });

    expect(stats.totalKmApprox).toBeGreaterThan(0);
    expect(stats.totalDaysTraveled).toBeGreaterThan(0);
    expect(stats.timeline.length).toBeGreaterThan(0);
    expect(stats.achievements.some((a) => a.id === 'first-country' && a.achieved)).toBe(true);
    expect(stats.achievements.some((a) => a.id === 'br-five-states' && a.achieved)).toBe(true);

    // Busca sem acento encontra "Jardín Botánico" em lugares e países como Brasil
    const searchResults = searchAtlasRecords('jardin botanico', {
      trips,
      countries,
      cities,
      places,
      docs,
      tasks,
      memories,
      wishes,
    });
    expect(searchResults.some((g) => g.key === 'places')).toBe(true);
    expect(
      searchResults
        .find((g) => g.key === 'places')
        ?.items.some((item) => item.title === 'Jardín Botánico'),
    ).toBe(true);
  });

  it('resolve Modo Em viagem nos modos auto, manual e off', () => {
    const tripRange: Trip = {
      id: 't-now',
      nome: 'Viagem Hoje',
      status: 'reservada',
      inicio: '2026-09-10',
      fim: '2026-09-20',
      interesses: [],
      caminhada: 'leve',
      participantes: [],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const tripAndamento: Trip = {
      ...tripRange,
      id: 't-and',
      nome: 'Em andamento',
      status: 'andamento',
      inicio: '2025-01-01',
      fim: '2025-01-05',
    };

    expect(resolveActiveOnTrip([tripAndamento, tripRange], undefined, '2026-09-14')?.id).toBe(
      't-now',
    );
    expect(resolveActiveOnTrip([tripAndamento], undefined, '2026-09-14')?.id).toBe('t-and');

    expect(
      resolveActiveOnTrip(
        [tripAndamento, tripRange],
        {
          id: 'singleton',
          casa: { lat: 0, lon: 0, nome: 'Casa' },
          moedaBase: 'BRL',
          tema: 'auto',
          rateCache: {},
          schemaVersion: 1,
          limiteDiaCargaH: 10,
          raioSugestaoKm: 3,
          modoEmViagem: 'off',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
        '2026-09-14',
      ),
    ).toBeNull();

    expect(
      resolveActiveOnTrip(
        [tripAndamento, tripRange],
        {
          id: 'singleton',
          casa: { lat: 0, lon: 0, nome: 'Casa' },
          moedaBase: 'BRL',
          tema: 'auto',
          rateCache: {},
          schemaVersion: 1,
          limiteDiaCargaH: 10,
          raioSugestaoKm: 3,
          modoEmViagem: 't-and',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
        '2026-09-14',
      )?.id,
    ).toBe('t-and');

    const nextAct = findNextUpcomingActivity(
      [
        {
          id: 'a1',
          tripId: 't-now',
          titulo: 'Café',
          categoria: 'cafe_bar',
          prioridade: 'alta',
          situacao: 'realizada',
          inicio: '08:00',
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'a2',
          tripId: 't-now',
          titulo: 'Museu',
          categoria: 'museu',
          prioridade: 'alta',
          situacao: 'planejada',
          inicio: '10:30',
          createdAt: '',
          updatedAt: '',
        },
      ],
      '09:00',
    );
    expect(nextAct?.id).toBe('a2');
  });

  it('une intervalos sobrepostos sem contar dias em dobro e limita viagem em andamento a todayISO', () => {
    const trip1: Trip = {
      id: 't-1',
      nome: 'Viagem Concluída',
      status: 'concluida',
      inicio: '2026-01-01',
      fim: '2026-01-10', // 10 dias
      interesses: [],
      caminhada: 'leve',
      participantes: ['Eu'],
      createdAt: '',
      updatedAt: '',
    };
    const trip2Overlap: Trip = {
      ...trip1,
      id: 't-2',
      nome: 'Subviagem Sobreposta',
      inicio: '2026-01-05',
      fim: '2026-01-12', // união [01..12] = 12 dias (não 10 + 8 = 18)
    };
    const tripOngoing: Trip = {
      ...trip1,
      id: 't-3',
      nome: 'Viagem Em Curso',
      status: 'andamento',
      inicio: '2026-03-01',
      fim: '2026-03-20',
    };

    const stats = computeTravelStats({
      countries: [],
      subdivisions: [],
      cities: [],
      trips: [trip1, trip2Overlap, tripOngoing],
      destinations: [],
      places: [],
      homeCoords: { lat: 0, lon: 0 },
      todayISO: '2026-03-04', // t-3 limitada a 2026-03-01..2026-03-04 (4 dias)
    });

    expect(stats.totalDaysTraveled).toBe(16);
  });
});
