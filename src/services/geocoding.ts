export interface GeocodingResult {
  id: string;
  nome: string;
  subtitulo: string;
  countryIso2?: string;
  city?: string;
  lat: number;
  lon: number;
  source: 'photon' | 'nominatim';
}

export interface ReverseGeocodeInfo {
  countryIso2?: string;
  countryName?: string;
  city?: string;
  displayName?: string;
}

const searchMemoryCache = new Map<string, GeocodingResult[]>();

export async function searchPlacesOnline(query: string): Promise<GeocodingResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  const cacheKey = clean.toLowerCase();
  const cached = searchMemoryCache.get(cacheKey);
  if (cached) return cached;

  const collected: GeocodingResult[] = [];

  try {
    const photonResp = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=8`,
    );
    if (photonResp.ok) {
      const data = (await photonResp.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            osm_id?: number;
            name?: string;
            city?: string;
            state?: string;
            country?: string;
            countrycode?: string;
          };
        }>;
      };

      for (const feat of data.features ?? []) {
        const coords = feat.geometry?.coordinates;
        if (!coords || coords.length < 2) continue;
        const p = feat.properties ?? {};
        const nome = p.name || p.city || clean;
        const subtitulo = [p.city && p.city !== nome ? p.city : undefined, p.state, p.country]
          .filter(Boolean)
          .join(', ');

        collected.push({
          id: `ph-${p.osm_id ?? `${coords[1]}-${coords[0]}`}`,
          nome,
          subtitulo: subtitulo || p.country || 'OpenStreetMap',
          countryIso2: p.countrycode ? p.countrycode.toUpperCase() : undefined,
          city: p.city || (p.state && !p.city ? p.state : undefined),
          lat: Number(coords[1].toFixed(5)),
          lon: Number(coords[0].toFixed(5)),
          source: 'photon',
        });
      }
    }
  } catch {
    // Segue para Nominatim ou retorna lista parcial offline
  }

  if (collected.length < 4) {
    try {
      const nomResp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&accept-language=pt-BR&limit=6&q=${encodeURIComponent(
          clean,
        )}`,
      );
      if (nomResp.ok) {
        const items = (await nomResp.json()) as Array<{
          place_id?: number;
          name?: string;
          display_name?: string;
          lat?: string;
          lon?: string;
          address?: {
            city?: string;
            town?: string;
            village?: string;
            state?: string;
            country?: string;
            country_code?: string;
          };
        }>;

        for (const item of items) {
          const lat = Number(item.lat);
          const lon = Number(item.lon);
          if (Number.isNaN(lat) || Number.isNaN(lon)) continue;

          // Deduplica resultados muito próximos (< ~100 m) já trazidos pelo Photon
          const alreadyNear = collected.some(
            (existing) => Math.hypot(existing.lat - lat, existing.lon - lon) < 0.0015,
          );
          if (alreadyNear) continue;

          const addr = item.address ?? {};
          const cityName = addr.city || addr.town || addr.village;
          const nome = item.name || item.display_name?.split(',')[0] || clean;
          const subtitulo = [cityName && cityName !== nome ? cityName : undefined, addr.state, addr.country]
            .filter(Boolean)
            .join(', ');

          collected.push({
            id: `nom-${item.place_id ?? `${lat}-${lon}`}`,
            nome,
            subtitulo: subtitulo || item.display_name || 'OpenStreetMap',
            countryIso2: addr.country_code ? addr.country_code.toUpperCase() : undefined,
            city: cityName,
            lat: Number(lat.toFixed(5)),
            lon: Number(lon.toFixed(5)),
            source: 'nominatim',
          });
        }
      }
    } catch {
      // Sem conexão: retorna o que houver
    }
  }

  if (collected.length > 0) {
    searchMemoryCache.set(cacheKey, collected);
  }
  return collected;
}

export async function reverseGeocodePoint(
  lat: number,
  lon: number,
): Promise<ReverseGeocodeInfo | null> {
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=pt-BR&lat=${lat}&lon=${lon}`,
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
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
    return {
      countryIso2: addr.country_code ? addr.country_code.toUpperCase() : undefined,
      countryName: addr.country,
      city: addr.city || addr.town || addr.village || addr.municipality,
      displayName: data.display_name,
    };
  } catch {
    return null;
  }
}
