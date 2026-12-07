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

  it('consulta Photon e Nominatim em conjunto, prioriza atrações naturais (ex.: Cataratas do Iguaçu) e usa cache LRU', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('photon.komoot.io')) {
        return jsonResponse({
          features: [
            {
              geometry: { coordinates: [-54.4851, -25.5961] },
              properties: {
                osm_type: 'W',
                osm_id: 201,
                osm_key: 'aeroway',
                osm_value: 'aerodrome',
                name: 'Aeroporto Internacional de Foz do Iguaçu / Cataratas',
                city: 'Foz do Iguaçu',
                country: 'Brasil',
                countrycode: 'br',
              },
            },
            {
              geometry: { coordinates: [-54.44, -25.68] },
              properties: {
                osm_type: 'W',
                osm_id: 202,
                osm_key: 'highway',
                osm_value: 'secondary',
                name: 'Rodovia das Cataratas',
                city: 'Foz do Iguaçu',
                country: 'Brasil',
                countrycode: 'br',
              },
            },
          ],
        });
      }
      return jsonResponse([
        {
          osm_type: 'relation',
          osm_id: 9901,
          category: 'waterway',
          type: 'waterfall',
          name: 'Cataratas do Iguaçu',
          lat: '-25.69526',
          lon: '-54.43667',
          namedetails: { 'name:pt': 'Cataratas do Iguaçu' },
          extratags: {
            opening_hours: 'Mo-Su 09:00-16:00',
            website: 'https://cataratasdoiguacu.com.br',
          },
          address: {
            city: 'Foz do Iguaçu',
            state: 'Paraná',
            country: 'Brasil',
            country_code: 'br',
          },
        },
      ]);
    });

    vi.stubGlobal('fetch', fetchMock);

    const results = await searchPlacesOnline('Cataratas do Iguaçu');
    expect(results.length).toBeGreaterThanOrEqual(2);
    expect(results[0]?.id).toBe('nom-relation-9901');
    expect(results[0]?.nome).toBe('Cataratas do Iguaçu');
    expect(results[0]?.typeLabel).toBe('Cachoeira');
    expect(results[0]?.suggestedCategory).toBe('parque_natureza');
    expect(results[0]?.openingHours).toBe('Mo-Su 09:00-16:00');
    expect(results[0]?.website).toBe('https://cataratasdoiguacu.com.br');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Segunda busca igual usa cache em memória sem chamar fetch novamente
    const cached = await searchPlacesOnline('  cataratas do iguaçu  ');
    expect(cached[0]?.id).toBe('nom-relation-9901');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('combina Photon e Nominatim e deduplica pontos próximos (< ~150 m) preferindo Nominatim', async () => {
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
          name: 'Plaza Grande Nominatim',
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
    expect(results.map((r) => r.id)).toEqual(['nom-relation-55', 'nom-way-99']);
    expect(results[0]?.source).toBe('nominatim');
  });

  it('faz fallback total para Nominatim em erro de rede no Photon e usa cache na geocodificação reversa', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('photon.komoot.io')) {
        throw new Error('Photon offline');
      }
      if (url.includes('/reverse?')) {
        return jsonResponse({
          name: 'Miradouro de Santa Luzia',
          category: 'tourism',
          type: 'viewpoint',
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
      name: 'Miradouro de Santa Luzia',
      typeLabel: 'Mirante',
      suggestedCategory: 'mirante',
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
