import type { PlaceCategory } from '@/types/models';
import { classifyOsmTags, normalizeSearchTerm } from '@/utils/osmPoiMapping';

export interface GeocodingResult {
  id: string;
  nome: string;
  subtitulo: string;
  countryIso2?: string;
  city?: string;
  lat: number;
  lon: number;
  source: 'photon' | 'nominatim';
  typeLabel?: string;
  suggestedCategory?: PlaceCategory;
  openingHours?: string;
  website?: string;
}

export interface ReverseGeocodeInfo {
  countryIso2?: string;
  countryName?: string;
  city?: string;
  displayName?: string;
  name?: string;
  typeLabel?: string;
  suggestedCategory?: PlaceCategory;
}

export interface GeocodingOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

const CACHE_MAX_ENTRIES = 100;
const CACHE_TTL_MS = 30 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 6000;
const NOMINATIM_MIN_INTERVAL_MS = 1000;

interface CacheRecord<T> {
  value: T;
  expiresAt: number;
}

const searchMemoryCache = new Map<string, CacheRecord<GeocodingResult[]>>();
const reverseMemoryCache = new Map<string, CacheRecord<ReverseGeocodeInfo | null>>();
const inFlightSearch = new Map<string, Promise<GeocodingResult[]>>();

let lastNominatimCallAt = 0;
let nominatimQueue: Promise<void> = Promise.resolve();

function getLruCache<T>(cache: Map<string, CacheRecord<T>>, key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return undefined;
  }
  // Atualiza ordem LRU
  cache.delete(key);
  cache.set(key, hit);
  return hit.value;
}

function setLruCache<T>(cache: Map<string, CacheRecord<T>>, key: string, value: T): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function createTimedSignal(
  externalSignal?: AbortSignal,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort(externalSignal?.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    controller.abort(new DOMException('Tempo limite excedido na geocodificação.', 'TimeoutError'));
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

function scheduleNominatim<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const run = nominatimQueue.then(async () => {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const elapsed = Date.now() - lastNominatimCallAt;
    const waitMs = Math.max(0, NOMINATIM_MIN_INTERVAL_MS - elapsed);
    if (waitMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        }, waitMs);
        const onAbort = () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        signal?.addEventListener('abort', onAbort, { once: true });
      });
    }
    lastNominatimCallAt = Date.now();
    return task();
  });

  nominatimQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function awaitWithExternalAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

interface RankedGeocodingResult {
  result: GeocodingResult;
  score: number;
}

function scoreGeocodingResult(
  result: GeocodingResult,
  normalizedQuery: string,
  priorityBoost: number,
): number {
  const normName = normalizeSearchTerm(result.nome);
  let score = priorityBoost;

  if (normName === normalizedQuery) {
    score += 45;
  } else if (normName.startsWith(normalizedQuery)) {
    score += 28;
  } else if (normName.includes(normalizedQuery)) {
    score += 18;
  } else {
    const queryWords = normalizedQuery.split(/\s+/).filter((w) => w.length >= 3);
    const matchedWords = queryWords.filter((w) => normName.includes(w)).length;
    score += matchedWords * 6;
  }

  if (result.source === 'nominatim') score += 4;
  if (result.openingHours) score += 2;
  if (result.website) score += 2;

  return score;
}

export async function searchPlacesOnline(
  query: string,
  options?: GeocodingOptions,
): Promise<GeocodingResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const cacheKey = clean.toLowerCase();
  const cached = getLruCache(searchMemoryCache, cacheKey);
  if (cached) return cached;

  const existingFlight = inFlightSearch.get(cacheKey);
  if (existingFlight) {
    return awaitWithExternalAbort(existingFlight, options?.signal);
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const normalizedQuery = normalizeSearchTerm(clean);

  const flightPromise = (async (): Promise<GeocodingResult[]> => {
    let anyProviderSucceeded = false;

    const fetchPhoton = async (): Promise<RankedGeocodingResult[]> => {
      const photonTiming = createTimedSignal(undefined, timeoutMs);
      try {
        const photonResp = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=8`,
          { signal: photonTiming.signal },
        );
        if (!photonResp.ok) return [];
        anyProviderSucceeded = true;

        const data = (await photonResp.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [unknown, unknown] };
            properties?: {
              osm_type?: string;
              osm_id?: number;
              osm_key?: string;
              osm_value?: string;
              name?: string;
              city?: string;
              state?: string;
              country?: string;
              countrycode?: string;
            };
          }>;
        };

        const items: RankedGeocodingResult[] = [];
        for (const feat of data.features ?? []) {
          const coords = feat.geometry?.coordinates;
          if (!coords || coords.length < 2) continue;
          const rawLon = Number(coords[0]);
          const rawLat = Number(coords[1]);
          if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) continue;

          const p = feat.properties ?? {};
          const nome = p.name || p.city || clean;
          const subtitulo = [p.city && p.city !== nome ? p.city : undefined, p.state, p.country]
            .filter(Boolean)
            .join(', ');
          const lat = Number(rawLat.toFixed(5));
          const lon = Number(rawLon.toFixed(5));
          const osmKey = p.osm_id !== undefined ? `${p.osm_type ?? 'n'}-${p.osm_id}` : `${lat}-${lon}`;
          const cls = classifyOsmTags({ osmKey: p.osm_key, osmValue: p.osm_value });

          const result: GeocodingResult = {
            id: `ph-${osmKey}`,
            nome,
            subtitulo: subtitulo || p.country || 'OpenStreetMap',
            countryIso2: p.countrycode ? p.countrycode.toUpperCase() : undefined,
            city: p.city || (p.state && !p.city ? p.state : undefined),
            lat,
            lon,
            source: 'photon',
            typeLabel: cls.typeLabel !== 'Local' ? cls.typeLabel : undefined,
            suggestedCategory: cls.suggestedCategory,
          };

          items.push({
            result,
            score: scoreGeocodingResult(result, normalizedQuery, cls.priorityBoost),
          });
        }
        return items;
      } catch {
        return [];
      } finally {
        photonTiming.cleanup();
      }
    };

    const fetchNominatim = async (): Promise<RankedGeocodingResult[]> => {
      const nomTiming = createTimedSignal(undefined, timeoutMs);
      try {
        const nomResp = await scheduleNominatim(
          () =>
            fetch(
              `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&namedetails=1&accept-language=pt-BR&limit=8&q=${encodeURIComponent(
                clean,
              )}`,
              { signal: nomTiming.signal },
            ),
          nomTiming.signal,
        );
        if (!nomResp.ok) return [];
        anyProviderSucceeded = true;

        const items = (await nomResp.json()) as Array<{
          place_id?: number;
          osm_type?: string;
          osm_id?: number;
          category?: string;
          type?: string;
          name?: string;
          display_name?: string;
          lat?: string;
          lon?: string;
          namedetails?: Record<string, string>;
          extratags?: Record<string, string>;
          address?: {
            city?: string;
            town?: string;
            village?: string;
            municipality?: string;
            state?: string;
            country?: string;
            country_code?: string;
          };
        }>;

        const ranked: RankedGeocodingResult[] = [];
        for (const item of items) {
          const rawLat = Number(item.lat);
          const rawLon = Number(item.lon);
          if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) continue;

          const addr = item.address ?? {};
          const cityName = addr.city || addr.town || addr.village || addr.municipality;
          const nome =
            item.namedetails?.['name:pt'] ||
            item.name ||
            item.display_name?.split(',')[0] ||
            clean;
          const subtitulo = [
            cityName && cityName !== nome ? cityName : undefined,
            addr.state,
            addr.country,
          ]
            .filter(Boolean)
            .join(', ');
          const lat = Number(rawLat.toFixed(5));
          const lon = Number(rawLon.toFixed(5));
          const idPart =
            item.osm_type && item.osm_id !== undefined
              ? `${item.osm_type}-${item.osm_id}`
              : `${item.place_id ?? `${lat}-${lon}`}`;

          const cls = classifyOsmTags({
            category: item.category,
            type: item.type,
            rawTags: item.extratags,
          });
          const openingHours = item.extratags?.opening_hours?.trim() || undefined;
          const website =
            item.extratags?.website?.trim() ||
            item.extratags?.['contact:website']?.trim() ||
            undefined;

          const result: GeocodingResult = {
            id: `nom-${idPart}`,
            nome,
            subtitulo: subtitulo || item.display_name || 'OpenStreetMap',
            countryIso2: addr.country_code ? addr.country_code.toUpperCase() : undefined,
            city: cityName,
            lat,
            lon,
            source: 'nominatim',
            typeLabel: cls.typeLabel !== 'Local' ? cls.typeLabel : undefined,
            suggestedCategory: cls.suggestedCategory,
            openingHours,
            website,
          };

          ranked.push({
            result,
            score: scoreGeocodingResult(result, normalizedQuery, cls.priorityBoost),
          });
        }
        return ranked;
      } catch {
        return [];
      } finally {
        nomTiming.cleanup();
      }
    };

    const [photonSettled, nominatimSettled] = await Promise.allSettled([
      fetchPhoton(),
      fetchNominatim(),
    ]);

    const photonItems = photonSettled.status === 'fulfilled' ? photonSettled.value : [];
    const nominatimItems = nominatimSettled.status === 'fulfilled' ? nominatimSettled.value : [];

    // Deduplica pontos muito próximos (< ~150 m) mantendo o item de maior pontuação (preferindo Nominatim em empates)
    const combined = [...nominatimItems, ...photonItems].sort((a, b) => b.score - a.score);
    const deduped: GeocodingResult[] = [];
    for (const candidate of combined) {
      const duplicate = deduped.some(
        (existing) =>
          Math.hypot(existing.lat - candidate.result.lat, existing.lon - candidate.result.lon) <
          0.0015,
      );
      if (!duplicate) {
        deduped.push(candidate.result);
      }
      if (deduped.length >= 12) break;
    }

    if (anyProviderSucceeded) {
      setLruCache(searchMemoryCache, cacheKey, deduped);
    }
    return deduped;
  })();

  inFlightSearch.set(cacheKey, flightPromise);
  try {
    return await awaitWithExternalAbort(flightPromise, options?.signal);
  } finally {
    inFlightSearch.delete(cacheKey);
  }
}

export async function reverseGeocodePoint(
  lat: number,
  lon: number,
  options?: GeocodingOptions,
): Promise<ReverseGeocodeInfo | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (options?.signal?.aborted) return null;

  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cached = getLruCache(reverseMemoryCache, cacheKey);
  if (cached !== undefined) return cached;

  const timing = createTimedSignal(options?.signal, options?.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const resp = await scheduleNominatim(
      () =>
        fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=pt-BR&lat=${lat}&lon=${lon}`,
          { signal: timing.signal },
        ),
      timing.signal,
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      name?: string;
      category?: string;
      type?: string;
      display_name?: string;
      address?: {
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        country?: string;
        country_code?: string;
      };
    };
    const addr = data.address ?? {};
    const cityName = addr.city || addr.town || addr.village || addr.municipality;
    const cls = classifyOsmTags({ category: data.category, type: data.type });
    const rawName = data.name?.trim();
    const info: ReverseGeocodeInfo = {
      countryIso2: addr.country_code ? addr.country_code.toUpperCase() : undefined,
      countryName: addr.country,
      city: cityName,
      displayName: data.display_name,
      name: rawName && rawName !== cityName ? rawName : undefined,
      typeLabel: cls.typeLabel !== 'Local' ? cls.typeLabel : undefined,
      suggestedCategory: cls.suggestedCategory,
    };
    setLruCache(reverseMemoryCache, cacheKey, info);
    return info;
  } catch {
    return null;
  } finally {
    timing.cleanup();
  }
}

export function __clearGeocodingCachesForTest(): void {
  searchMemoryCache.clear();
  reverseMemoryCache.clear();
  inFlightSearch.clear();
  lastNominatimCallAt = 0;
  nominatimQueue = Promise.resolve();
}
