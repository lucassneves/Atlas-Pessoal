import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  buildRouteLineGeoJson,
  calculateRouteDistanceKm,
  deleteRouteLine,
  restoreRouteLine,
  saveRouteLine,
  updateRouteLineMeta,
} from '@/db/routeLineActions';
import { seedTestFixtures } from '@/test/fixtures';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const instance = createDatabase(`test-routes-${crypto.randomUUID()}`);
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

describe('routeLineActions', () => {
  it('calcula distância em km com @turf/length e executa CRUD completo com Undo e GeoJSON', async () => {
    const testDb = await makeSeededDb();

    // Copacabana -> Ipanema (~3 km)
    const coords: [number, number][] = [
      [-43.1823, -22.9711],
      [-43.2048, -22.9838],
    ];
    const km = calculateRouteDistanceKm(coords);
    expect(km).toBeGreaterThan(2);
    expect(km).toBeLessThan(4);

    const saved = await saveRouteLine(
      {
        nome: 'Caminhada Orla Sul',
        cor: '#C46D3B',
        tripId: 'trip-equador-colombia',
        data: '2026-09-14',
        coordinates: coords,
      },
      testDb,
    );

    expect(saved.nome).toBe('Caminhada Orla Sul');
    expect(saved.distanciaKm).toBe(km);
    expect(await testDb.routeLines.count()).toBe(1);

    const updated = await updateRouteLineMeta(
      saved.id,
      { nome: 'Orla Copacabana–Ipanema', cor: '#15464E' },
      testDb,
    );
    expect(updated?.nome).toBe('Orla Copacabana–Ipanema');
    expect(updated?.cor).toBe('#15464E');

    const geojsonStr = buildRouteLineGeoJson(updated!);
    const parsed = JSON.parse(geojsonStr) as {
      type: string;
      properties: { nome: string; distanciaKm: number };
      geometry: { type: string; coordinates: [number, number][] };
    };
    expect(parsed.type).toBe('Feature');
    expect(parsed.properties.nome).toBe('Orla Copacabana–Ipanema');
    expect(parsed.geometry.type).toBe('LineString');
    expect(parsed.geometry.coordinates).toHaveLength(2);

    const removed = await deleteRouteLine(saved.id, testDb);
    expect(await testDb.routeLines.count()).toBe(0);

    await restoreRouteLine(removed!, testDb);
    expect(await testDb.routeLines.count()).toBe(1);
  });
});
