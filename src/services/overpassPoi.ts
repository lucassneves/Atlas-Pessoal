import { CATEGORY_PIN_DEFAULTS } from '@/config/pinCatalog';
import type { PlaceCategory } from '@/types/models';
import { classifyOsmTags } from '@/utils/osmPoiMapping';

export const OSM_POI_MIN_ZOOM = 10;

export interface MapBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface OsmMapPoi {
  id: string;
  nome: string;
  lat: number;
  lon: number;
  typeLabel: string;
  suggestedCategory: PlaceCategory;
  pinColor: string;
  openingHours?: string;
  website?: string;
}

interface CacheRecord {
  items: OsmMapPoi[];
  expiresAt: number;
}

const CACHE_MAX_ENTRIES = 60;
const CACHE_TTL_MS = 15 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 12000;
const MAX_BBOX_SPAN_DEG = 1.2;

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
] as const;

const poiMemoryCache = new Map<string, CacheRecord>();

function clampBounds(bounds: MapBounds): MapBounds {
  const centerLat = (bounds.south + bounds.north) / 2;
  const centerLon = (bounds.west + bounds.east) / 2;
  const halfLat = Math.min(MAX_BBOX_SPAN_DEG / 2, Math.max(0.01, (bounds.north - bounds.south) / 2));
  const halfLon = Math.min(MAX_BBOX_SPAN_DEG / 2, Math.max(0.01, (bounds.east - bounds.west) / 2));

  return {
    south: Math.max(-85, Number((centerLat - halfLat).toFixed(4))),
    west: Math.max(-180, Number((centerLon - halfLon).toFixed(4))),
    north: Math.min(85, Number((centerLat + halfLat).toFixed(4))),
    east: Math.min(180, Number((centerLon + halfLon).toFixed(4))),
  };
}

function buildCacheKey(bounds: MapBounds, detailTier: 'regional' | 'detailed'): string {
  return [
    detailTier,
    bounds.south.toFixed(2),
    bounds.west.toFixed(2),
    bounds.north.toFixed(2),
    bounds.east.toFixed(2),
  ].join(':');
}

function buildOverpassQuery(bounds: MapBounds, includeDetailed: boolean): string {
  const b = `${bounds.south},${bounds.west},${bounds.north},${bounds.east}`;
  const lines = [
    `nwr["waterway"="waterfall"]["name"](${b});`,
    `nwr["natural"~"^(waterfall|peak|beach|cave_entrance|cliff|spring|glacier|volcano)$"]["name"](${b});`,
    `nwr["boundary"="national_park"]["name"](${b});`,
    `nwr["leisure"~"^(nature_reserve|park)$"]["name"](${b});`,
    `nwr["tourism"~"^(attraction|viewpoint|museum|gallery|theme_park|zoo|aquarium|artwork)$"]["name"](${b});`,
    `nwr["historic"~"^(monument|memorial|castle|palace|ruins|archaeological_site)$"]["name"](${b});`,
  ];

  if (includeDetailed) {
    lines.push(
      `nwr["amenity"~"^(restaurant|cafe|bar)$"]["name"](${b});`,
      `nwr["tourism"~"^(hotel|hostel|resort|guest_house)$"]["name"](${b});`,
    );
  }

  return `[out:json][timeout:10];(${lines.join('')});out center 120;`;
}

interface OverpassElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

export async function fetchOsmPoisInBounds(
  rawBounds: MapBounds,
  zoom: number,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<OsmMapPoi[]> {
  if (zoom < OSM_POI_MIN_ZOOM) return [];
  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const bounds = clampBounds(rawBounds);
  const includeDetailed = zoom >= 13;
  const detailTier = includeDetailed ? 'detailed' : 'regional';
  const cacheKey = buildCacheKey(bounds, detailTier);

  const hit = poiMemoryCache.get(cacheKey);
  if (hit && Date.now() <= hit.expiresAt) {
    poiMemoryCache.delete(cacheKey);
    poiMemoryCache.set(cacheKey, hit);
    return hit.items;
  }
  if (hit) poiMemoryCache.delete(cacheKey);

  const query = buildOverpassQuery(bounds, includeDetailed);
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort(options?.signal?.reason);
  options?.signal?.addEventListener('abort', onExternalAbort, { once: true });
  const timer = setTimeout(() => {
    controller.abort(new DOMException('Timeout Overpass', 'TimeoutError'));
  }, timeoutMs);

  try {
    let elements: OverpassElement[] | null = null;

    for (const endpoint of OVERPASS_ENDPOINTS) {
      if (controller.signal.aborted) break;
      try {
        const resp = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        if (!resp.ok) continue;
        const json = (await resp.json()) as { elements?: OverpassElement[] };
        if (Array.isArray(json.elements)) {
          elements = json.elements;
          break;
        }
      } catch (err) {
        if (options?.signal?.aborted) throw err;
        // Tenta o próximo servidor Overpass em fallback
      }
    }

    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (!elements) {
      throw new Error('Serviço de POIs do OpenStreetMap indisponível no momento.');
    }

    const ranked: Array<{ poi: OsmMapPoi; boost: number }> = [];
    const seenIds = new Set<string>();

    for (const el of elements) {
      const tags = el.tags ?? {};
      const nome = (tags['name:pt'] || tags.name || '').trim();
      if (!nome) continue;

      const rawLat = el.lat ?? el.center?.lat;
      const rawLon = el.lon ?? el.center?.lon;
      if (typeof rawLat !== 'number' || typeof rawLon !== 'number') continue;
      if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) continue;

      const id = `osm-${el.type ?? 'n'}-${el.id ?? `${rawLat.toFixed(5)}-${rawLon.toFixed(5)}`}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const cls = classifyOsmTags({ rawTags: tags });
      const pinColor = CATEGORY_PIN_DEFAULTS[cls.suggestedCategory]?.color ?? '#1F6F78';
      const openingHours = tags.opening_hours?.trim() || undefined;
      const website = tags.website?.trim() || tags['contact:website']?.trim() || undefined;

      ranked.push({
        poi: {
          id,
          nome,
          lat: Number(rawLat.toFixed(5)),
          lon: Number(rawLon.toFixed(5)),
          typeLabel: cls.typeLabel,
          suggestedCategory: cls.suggestedCategory,
          pinColor,
          openingHours,
          website,
        },
        boost: cls.priorityBoost,
      });
    }

    const items = ranked
      .sort((a, b) => b.boost - a.boost || a.poi.nome.localeCompare(b.poi.nome, 'pt-BR'))
      .map((entry) => entry.poi);

    if (poiMemoryCache.size >= CACHE_MAX_ENTRIES) {
      const oldest = poiMemoryCache.keys().next().value;
      if (oldest !== undefined) poiMemoryCache.delete(oldest);
    }
    poiMemoryCache.set(cacheKey, { items, expiresAt: Date.now() + CACHE_TTL_MS });

    return items;
  } finally {
    clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export function __clearOverpassCacheForTest(): void {
  poiMemoryCache.clear();
}
