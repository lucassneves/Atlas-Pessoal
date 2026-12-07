import length from '@turf/length';
import { lineString } from '@turf/helpers';
import type { Feature, LineString } from 'geojson';
import { z } from 'zod';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { RouteLine } from '@/types/models';

export const ROUTE_COLOR_SWATCHES = [
  '#15464E',
  '#C46D3B',
  '#2F6F4E',
  '#8B5E3C',
  '#7C3AED',
  '#B42318',
] as const;

export const routeLineInputSchema = z.object({
  id: z.string().optional(),
  nome: z.string().trim().min(1, 'Informe o nome da rota.').max(120),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor hex inválida.'),
  tripId: z.string().optional(),
  data: z.string().optional(),
  coordinates: z
    .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
    .min(2, 'Marque ao menos 2 pontos para traçar a rota.'),
});

export type SaveRouteLineInput = z.infer<typeof routeLineInputSchema>;

export function deduplicateConsecutiveCoords(
  coords: [number, number][],
): [number, number][] {
  const result: [number, number][] = [];
  for (const pt of coords) {
    const prev = result[result.length - 1];
    if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) {
      result.push([Number(pt[0].toFixed(6)), Number(pt[1].toFixed(6))]);
    }
  }
  return result;
}

export function calculateRouteDistanceKm(coordinates: [number, number][]): number {
  const clean = deduplicateConsecutiveCoords(coordinates);
  if (clean.length < 2) return 0;
  const km = length(lineString(clean), { units: 'kilometers' });
  return Number(km.toFixed(2));
}

export function parseRouteLineFeature(
  route: Pick<RouteLine, 'geojson' | 'nome' | 'cor' | 'distanciaKm' | 'tripId' | 'data'>,
): Feature<LineString> | null {
  try {
    const parsed = JSON.parse(route.geojson) as
      | Feature<LineString>
      | LineString
      | { type?: string; geometry?: LineString; properties?: Record<string, unknown> };

    if (parsed.type === 'LineString' && Array.isArray((parsed as LineString).coordinates)) {
      return {
        type: 'Feature',
        properties: {
          nome: route.nome,
          cor: route.cor,
          distanciaKm: route.distanciaKm,
          tripId: route.tripId,
          data: route.data,
        },
        geometry: parsed as LineString,
      };
    }

    if (
      parsed.type === 'Feature' &&
      parsed.geometry?.type === 'LineString' &&
      Array.isArray(parsed.geometry.coordinates)
    ) {
      return {
        type: 'Feature',
        properties: {
          ...(parsed.properties ?? {}),
          nome: route.nome,
          cor: route.cor,
          distanciaKm: route.distanciaKm,
          tripId: route.tripId,
          data: route.data,
        },
        geometry: parsed.geometry,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export async function saveRouteLine(
  rawInput: SaveRouteLineInput,
  database: AtlasPessoalDB = db,
): Promise<RouteLine> {
  const parsed = routeLineInputSchema.parse({
    ...rawInput,
    coordinates: deduplicateConsecutiveCoords(rawInput.coordinates),
  });
  const now = new Date().toISOString();
  const existing = parsed.id ? await database.routeLines.get(parsed.id) : undefined;
  const distanciaKm = calculateRouteDistanceKm(parsed.coordinates);

  const feature: Feature<LineString> = {
    type: 'Feature',
    properties: {
      nome: parsed.nome,
      cor: parsed.cor,
      distanciaKm,
      tripId: parsed.tripId || undefined,
      data: parsed.data || undefined,
    },
    geometry: {
      type: 'LineString',
      coordinates: parsed.coordinates,
    },
  };

  const record: RouteLine = {
    id: existing?.id ?? `route-${crypto.randomUUID()}`,
    tripId: parsed.tripId || undefined,
    data: parsed.data || undefined,
    nome: parsed.nome,
    cor: parsed.cor,
    geojson: JSON.stringify(feature),
    distanciaKm,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await database.routeLines.put(record);
  return record;
}

export async function updateRouteLineMeta(
  id: string,
  patch: { nome?: string; cor?: string; tripId?: string; data?: string },
  database: AtlasPessoalDB = db,
): Promise<RouteLine | undefined> {
  const existing = await database.routeLines.get(id);
  if (!existing) return undefined;

  const nome = patch.nome !== undefined ? patch.nome.trim() || existing.nome : existing.nome;
  const cor =
    patch.cor && /^#[0-9a-fA-F]{6}$/.test(patch.cor) ? patch.cor : existing.cor;
  const tripId = patch.tripId !== undefined ? patch.tripId || undefined : existing.tripId;
  const data = patch.data !== undefined ? patch.data || undefined : existing.data;

  const parsedFeature = parseRouteLineFeature(existing);
  const nextGeojson = parsedFeature
    ? JSON.stringify({
        ...parsedFeature,
        properties: {
          ...(parsedFeature.properties ?? {}),
          nome,
          cor,
          tripId,
          data,
        },
      })
    : existing.geojson;

  const updated: RouteLine = {
    ...existing,
    nome,
    cor,
    tripId,
    data,
    geojson: nextGeojson,
    updatedAt: new Date().toISOString(),
  };

  await database.routeLines.put(updated);
  return updated;
}

export async function deleteRouteLine(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<RouteLine | undefined> {
  const existing = await database.routeLines.get(id);
  if (!existing) return undefined;
  await database.routeLines.delete(id);
  return existing;
}

export async function restoreRouteLine(
  route: RouteLine,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.routeLines.put(route);
}

export function buildRouteLineGeoJson(route: RouteLine): string {
  const feature = parseRouteLineFeature(route);
  if (!feature) {
    return route.geojson;
  }
  return JSON.stringify(
    {
      type: 'Feature',
      properties: {
        nome: route.nome,
        cor: route.cor,
        distanciaKm: route.distanciaKm,
        ...(route.tripId ? { tripId: route.tripId } : {}),
        ...(route.data ? { data: route.data } : {}),
      },
      geometry: feature.geometry,
    },
    null,
    2,
  );
}
