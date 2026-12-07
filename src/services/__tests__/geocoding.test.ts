import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __clearGeocodingCachesForTest,
  reverseGeocodePoint,
  searchPlacesOnline,
} from '@/services/geocoding';

function jsonResponse(payload: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => payload,
  } as Response;
}

describe('geocoding service (Photon, Nominatim fallback, LRU cache, dedup e AbortSignal)', () => {
  beforeEach(() => {
    __clearGeocodingCachesForTest();
  });

  it('usa osm_type+osm_id no Photon e evita colisões de ID', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('photon.komoot.io')) {
        return jsonResponse({
          features: [
            {
              geometry: { coordinates: [2.3522, 48.8566] },
              properties: {
                osm_type: 'N',
                osm_id: 1001,
                name: 'Louvre Node',
                city: 'Paris',
                country: 'France',
                countrycode: 'fr',
              },
            },
            {
              geometry: { coordinates: [2.3599, 48.8611] },
              properties: {
                osm_type: 'W',
                osm_id: 1001,
                name: 'Louvre Way',
                city: 'Paris',
                country: 'France',
                countrycode: 'fr',
              },
            },
            {
              geometry: { coordinates: [2.2945, 48.8584] },
              properties: {
                osm_type: 'R',
                osm_id: 2002,
                name: 'Torre Eiffel',
                city: 'Paris',
                country: 'France',
                countrycode: 'fr',
              },
            },
            {
              geometry: { coordinates: [2.3499, 48.853] },
              properties: {
                osm_type: 'W',
                osm_id: 3003,
                name: 'Notre-Dame',
                city: 'Paris',
                country: 'France',
                countrycode: 'fr',
              },
            },
          ],
        });
      }
      throw new Error('Nominatim não deve ser chamado com >= 4 resultados do Photon');
    });

    vi.stubGlobal('fetch', fetchMock);

    const results = await searchPlacesOnline('Paris');
    expect(results).toHaveLength(4);
    expect(results[0]?.id).toBe('ph-N-1001');
    expect(results[1]?.id).toBe('ph-W-1001');
    expect(results[0]?.countryIso2).toBe('FR');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Segunda busca igual usa cache em memória sem chamar fetch novamente
    const cached = await searchPlacesOnline('  paris  ');
    expect(cached).toHaveLength(4);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('faz fallback para Nominatim quando Photon falha e deduplica pontos próximos (< ~100 m)', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('photon.komoot.io')) {
        return jsonResponse({
          features: [
            {
              geometry: { coordinates: [-78.5124, -0.2201] },
              properties: {
                osm_type: 'N',
                osm_id: 55,
                name: 'Plaza Grande Photon',
                city: 'Quito',
                country: 'Ecuador',
                countrycode: 'ec',
              },
            },
          ],
        });
      }
      return jsonResponse([
        {
          osm_type: 'relation',
          osm_id: 55,
          name: 'Plaza Grande Duplicada',
          lat: '-0.2202',
          lon: '-78.5125',
          address: { city: 'Quito', country: 'Ecuador', country_code: 'ec' },
        },
        {
          osm_type: 'way',
          osm_id: 99,
          name: 'Basílica del Voto Nacional',
          lat: '-0.215',
          lon: '-78.507',
          address: { city: 'Quito', state: 'Pichincha', country: 'Ecuador', country_code: 'ec' },
        },
      ]);
    });

    vi.stubGlobal('fetch', fetchMock);

    const results = await searchPlacesOnline('Quito');
    expect(results.map((r) => r.id)).toEqual(['ph-N-55', 'nom-way-99']);
    expect(results[1]?.source).toBe('nominatim');
  });

  it('faz fallback total para Nominatim em erro de rede no Photon e usa cache na geocodificação reversa', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('photon.komoot.io')) {
        throw new Error('Photon offline');
      }
      if (url.includes('/reverse?')) {
        return jsonResponse({
          display_name: 'Lisboa, Portugal',
          address: { municipality: 'Lisboa', country: 'Portugal', country_code: 'pt' },
        });
      }
      return jsonResponse([
        {
          place_id: 777,
          name: 'Alfama',
          lat: '38.7117',
          lon: '-9.1303',
          address: { city: 'Lisboa', country: 'Portugal', country_code: 'pt' },
        },
      ]);
    });

    vi.stubGlobal('fetch', fetchMock);

    const search = await searchPlacesOnline('Alfama');
    expect(search).toHaveLength(1);
    expect(search[0]?.id).toBe('nom-777');

    // Agora limpa somente o timer entre Nominatims testando reverse com cache LRU
    __clearGeocodingCachesForTest();
    fetchMock.mockClear();

    const rev1 = await reverseGeocodePoint(38.7117, -9.1303);
    const rev2 = await reverseGeocodePoint(38.7117, -9.1303);
    expect(rev1).toEqual({
      countryIso2: 'PT',
      countryName: 'Portugal',
      city: 'Lisboa',
      displayName: 'Lisboa, Portugal',
    });
    expect(rev2).toEqual(rev1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('respeita AbortSignal e ignora coordenadas não finitas na busca reversa', async () => {
    const controller = new AbortController();
    controller.abort();

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(searchPlacesOnline('Roma', { signal: controller.signal })).rejects.toThrow();
    expect(await reverseGeocodePoint(Number.NaN, -46)).toBeNull();
    expect(await reverseGeocodePoint(41.9, 12.5, { signal: controller.signal })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    // Abort após iniciar requisição pendente (timeoutMs curto)
    const pendingController = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          }),
      ),
    );
    const promise = searchPlacesOnline('Tóquio', {
      signal: pendingController.signal,
      timeoutMs: 5000,
    });
    pendingController.abort();
    await expect(promise).rejects.toThrow(/Aborted|abort/i);
  });
});
