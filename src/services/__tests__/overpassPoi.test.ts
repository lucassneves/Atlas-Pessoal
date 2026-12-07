import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __clearOverpassCacheForTest,
  fetchOsmPoisInBounds,
} from '@/services/overpassPoi';

function jsonResponse(payload: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => payload,
  } as Response;
}

describe('overpassPoi service (POIs sob demanda no mapa 3D)', () => {
  beforeEach(() => {
    __clearOverpassCacheForTest();
  });

  const sampleBounds = {
    south: -25.75,
    west: -54.55,
    north: -25.6,
    east: -54.35,
  };

  it('retorna lista vazia quando o zoom é menor que o mínimo (10)', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const pois = await fetchOsmPoisInBounds(sampleBounds, 8.5);
    expect(pois).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('classifica cachoeiras, parques e mirantes, ordena por relevância e usa cache LRU', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        elements: [
          {
            type: 'node',
            id: 1,
            lat: -25.691,
            lon: -54.439,
            tags: {
              name: 'Restaurante Porto Canoas',
              amenity: 'restaurant',
              opening_hours: '11:30-16:00',
            },
          },
          {
            type: 'way',
            id: 2,
            center: { lat: -25.6953, lon: -54.4367 },
            tags: {
              name: 'Iguazu Falls',
              'name:pt': 'Cataratas do Iguaçu',
              waterway: 'waterfall',
              website: 'https://cataratasdoiguacu.com.br',
            },
          },
          {
            type: 'node',
            id: 3,
            lat: -25.693,
            lon: -54.438,
            tags: {
              name: 'Mirante Garganta do Diabo',
              tourism: 'viewpoint',
            },
          },
        ],
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const pois = await fetchOsmPoisInBounds(sampleBounds, 13.5);
    expect(pois).toHaveLength(3);
    expect(pois[0]).toMatchObject({
      id: 'osm-way-2',
      nome: 'Cataratas do Iguaçu',
      typeLabel: 'Cachoeira',
      suggestedCategory: 'parque_natureza',
      website: 'https://cataratasdoiguacu.com.br',
    });
    expect(pois[1]?.typeLabel).toBe('Mirante');
    expect(pois[2]?.openingHours).toBe('11:30-16:00');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Segunda consulta equivalente usa cache em memória
    const cached = await fetchOsmPoisInBounds(sampleBounds, 13.8);
    expect(cached).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('faz fallback para servidor secundário quando o primário falha', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('overpass-api.de')) {
        return jsonResponse({}, false, 504);
      }
      return jsonResponse({
        elements: [
          {
            type: 'relation',
            id: 55,
            center: { lat: -25.65, lon: -54.42 },
            tags: {
              name: 'Parque Nacional do Iguaçu',
              boundary: 'national_park',
            },
          },
        ],
      });
    });

    vi.stubGlobal('fetch', fetchMock);

    const pois = await fetchOsmPoisInBounds(sampleBounds, 11);
    expect(pois).toHaveLength(1);
    expect(pois[0]?.typeLabel).toBe('Parque nacional');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
