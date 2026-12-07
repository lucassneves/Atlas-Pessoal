import { geoArea, geoCentroid, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry, MultiPolygon } from 'geojson';
import countries from 'i18n-iso-countries';
import ptLocale from 'i18n-iso-countries/langs/pt.json';
import { feature as topoFeature, merge as topoMerge } from 'topojson-client';
import type {
  GeometryCollection,
  GeometryObject,
  MultiPolygon as TopoMultiPolygon,
  Polygon as TopoPolygon,
  Topology,
} from 'topojson-specification';
import worldAtlas from 'world-atlas/countries-110m.json';
import type { ContinentName } from '@/data/geoCatalog';
import brStatesTopo from '@/data/geo/br-states.topo.json';
import ukRegionsTopo from '@/data/geo/uk-regions.topo.json';

countries.registerLocale(ptLocale);

export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 500;

export function createAtlasProjection() {
  return geoNaturalEarth1().fitExtent(
    [
      [14, 14],
      [MAP_WIDTH - 14, MAP_HEIGHT - 14],
    ],
    { type: 'Sphere' },
  );
}

export interface WorldCountryFeature {
  key: string;
  iso2: string | null;
  fallbackName: string;
  feature: Feature<Geometry>;
}

export interface SubdivisionFeature {
  id: string;
  countryIso2: 'BR' | 'GB';
  nome: string;
  feature: Feature<Geometry>;
}

const SPECIAL_NAME_TO_ISO2: Record<string, string> = {
  Kosovo: 'XK',
  'N. Cyprus': 'CY',
  Somaliland: 'SO',
};

function buildWorldFeatures(): WorldCountryFeature[] {
  const topology = worldAtlas as unknown as Topology<{
    countries: GeometryCollection<{ name?: string }>;
  }>;
  const collection = topoFeature(
    topology,
    topology.objects.countries,
  ) as FeatureCollection<Geometry, { name?: string }>;

  return collection.features.map((feat, idx) => {
    const rawId = feat.id;
    const fallbackName = feat.properties?.name ?? `Região ${idx + 1}`;
    let iso2: string | null = null;

    if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') {
      const padded = String(rawId).padStart(3, '0');
      iso2 = countries.numericToAlpha2(padded) ?? null;
    }
    if (!iso2 && fallbackName in SPECIAL_NAME_TO_ISO2) {
      iso2 = SPECIAL_NAME_TO_ISO2[fallbackName] ?? null;
    }

    return {
      key: `${iso2 ?? 'unmapped'}-${String(rawId ?? idx)}`,
      iso2,
      fallbackName,
      feature: feat,
    };
  });
}

function buildBrazilSubdivisionFeatures(): SubdivisionFeature[] {
  const topology = brStatesTopo as unknown as Topology<{
    estados: GeometryCollection<{ nome?: string }>;
  }>;
  const collection = topoFeature(
    topology,
    topology.objects.estados,
  ) as FeatureCollection<Geometry, { nome?: string }>;

  return collection.features.map((feat) => {
    const uf = String(feat.id ?? '').toUpperCase();
    return {
      id: `BR-${uf}`,
      countryIso2: 'BR',
      nome: feat.properties?.nome ?? uf,
      feature: feat,
    };
  });
}

type UkRegionProps = { AREACD: string; AREANM: string };
type UkPolygonGeom = TopoPolygon<UkRegionProps> | TopoMultiPolygon<UkRegionProps>;

function isUkPolygon(geom: GeometryObject<UkRegionProps>): geom is UkPolygonGeom {
  return geom.type === 'Polygon' || geom.type === 'MultiPolygon';
}

function buildUkSubdivisionFeatures(): SubdivisionFeature[] {
  const topology = ukRegionsTopo as unknown as Topology<{
    UKregionmerc: GeometryCollection<UkRegionProps>;
  }>;
  const geometries = topology.objects.UKregionmerc.geometries.filter(isUkPolygon);

  const englandGeoms = geometries.filter((g) => g.properties?.AREACD?.startsWith('E12'));
  const scotlandGeom = geometries.find((g) => g.properties?.AREACD === 'S92000003');
  const walesGeom = geometries.find((g) => g.properties?.AREACD === 'W92000004');
  const niGeom = geometries.find((g) => g.properties?.AREACD === 'N92000002');

  const items: SubdivisionFeature[] = [];

  if (englandGeoms.length > 0) {
    const englandMulti: MultiPolygon = topoMerge(topology, englandGeoms);
    items.push({
      id: 'GB-ENG',
      countryIso2: 'GB',
      nome: 'Inglaterra',
      feature: {
        type: 'Feature',
        id: 'GB-ENG',
        properties: { nome: 'Inglaterra' },
        geometry: englandMulti,
      },
    });
  }

  const singleEntries: Array<{
    geom: (typeof geometries)[number] | undefined;
    id: string;
    nome: string;
  }> = [
    { geom: scotlandGeom, id: 'GB-SCT', nome: 'Escócia' },
    { geom: walesGeom, id: 'GB-WLS', nome: 'País de Gales' },
    { geom: niGeom, id: 'GB-NIR', nome: 'Irlanda do Norte' },
  ];

  for (const entry of singleEntries) {
    if (!entry.geom) continue;
    const geomFeature = topoFeature(topology, entry.geom) as unknown as Feature<Geometry>;
    items.push({
      id: entry.id,
      countryIso2: 'GB',
      nome: entry.nome,
      feature: geomFeature,
    });
  }

  return items;
}

export const WORLD_COUNTRY_FEATURES = buildWorldFeatures();
export const BRAZIL_SUBDIVISION_FEATURES = buildBrazilSubdivisionFeatures();
export const UK_SUBDIVISION_FEATURES = buildUkSubdivisionFeatures();
export const ALL_SUBDIVISION_FEATURES = [
  ...BRAZIL_SUBDIVISION_FEATURES,
  ...UK_SUBDIVISION_FEATURES,
];

export const CONTINENT_LIST: ContinentName[] = [
  'África',
  'América do Norte e Central',
  'América do Sul',
  'Ásia',
  'Europa',
  'Oceania',
  'Antártida',
];

const CONTINENT_GEO_BOXES: Record<ContinentName, [[number, number], [number, number]]> = {
  África: [
    [-20, -36],
    [54, 38],
  ],
  'América do Norte e Central': [
    [-168, 7],
    [-52, 74],
  ],
  'América do Sul': [
    [-84, -57],
    [-33, 13],
  ],
  Ásia: [
    [25, -10],
    [152, 76],
  ],
  Europa: [
    [-24, 34],
    [48, 72],
  ],
  Oceania: [
    [110, -48],
    [179, -4],
  ],
  Antártida: [
    [-175, -85],
    [175, -60],
  ],
};

export function computeBoundsZoomTransform(
  bounds: [[number, number], [number, number]],
  maxScale = 8,
  paddingFactor = 0.86,
): { k: number; x: number; y: number } {
  const [[x0, y0], [x1, y1]] = bounds;
  const dx = Math.max(8, x1 - x0);
  const dy = Math.max(8, y1 - y0);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const k = Math.max(1, Math.min(maxScale, paddingFactor / Math.max(dx / MAP_WIDTH, dy / MAP_HEIGHT)));
  return {
    k,
    x: MAP_WIDTH / 2 - k * cx,
    y: MAP_HEIGHT / 2 - k * cy,
  };
}

export function getContinentViewportTransform(continent: ContinentName | 'todos') {
  if (continent === 'todos') {
    return { k: 1, x: 0, y: 0 };
  }
  const projection = createAtlasProjection();
  const pathGen = geoPath(projection);
  const [[minLon, minLat], [maxLon, maxLat]] = CONTINENT_GEO_BOXES[continent];

  const midLon = (minLon + maxLon) / 2;
  const midLat = (minLat + maxLat) / 2;

  const boxFeature: GeoPermissibleObjects = {
    type: 'MultiPoint',
    coordinates: [
      [minLon, minLat],
      [maxLon, minLat],
      [maxLon, maxLat],
      [minLon, maxLat],
      [midLon, minLat],
      [midLon, maxLat],
      [minLon, midLat],
      [maxLon, midLat],
    ],
  };

  return computeBoundsZoomTransform(pathGen.bounds(boxFeature), 6, 0.88);
}

export function getCountryViewportTransform(iso2: string) {
  const projection = createAtlasProjection();
  const pathGen = geoPath(projection);
  const matching = WORLD_COUNTRY_FEATURES.filter((f) => f.iso2 === iso2);
  if (matching.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const item of matching) {
    const [[x0, y0], [x1, y1]] = pathGen.bounds(item.feature);
    if (Number.isFinite(x0)) minX = Math.min(minX, x0);
    if (Number.isFinite(y0)) minY = Math.min(minY, y0);
    if (Number.isFinite(x1)) maxX = Math.max(maxX, x1);
    if (Number.isFinite(y1)) maxY = Math.max(maxY, y1);
  }

  if (!Number.isFinite(minX)) return null;
  return computeBoundsZoomTransform(
    [
      [minX, minY],
      [maxX, maxY],
    ],
    6.5,
    0.72,
  );
}

export interface GeoCoords {
  lat: number;
  lon: number;
}

function toFixedCoords(lon: number, lat: number): GeoCoords | null {
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return {
    lat: Number(lat.toFixed(5)),
    lon: Number(lon.toFixed(5)),
  };
}

export function getSubdivisionCentroid(subdivisionId: string): GeoCoords | null {
  const item = ALL_SUBDIVISION_FEATURES.find((s) => s.id === subdivisionId);
  if (!item) return null;
  const projection = createAtlasProjection();
  const pathGen = geoPath(projection);
  const [px, py] = pathGen.centroid(item.feature);
  if (Number.isFinite(px) && Number.isFinite(py) && projection.invert) {
    const inverted = projection.invert([px, py]);
    if (inverted) {
      return toFixedCoords(inverted[0], inverted[1]);
    }
  }
  const [lon, lat] = geoCentroid(item.feature);
  return toFixedCoords(lon, lat);
}

export function getCountryCentroid(iso2: string): GeoCoords | null {
  const matching = WORLD_COUNTRY_FEATURES.filter((f) => f.iso2 === iso2);
  if (matching.length === 0) return null;

  const first = matching[0];
  if (!first) return null;

  let mainFeature = first.feature;
  let largestArea = geoArea(mainFeature);
  for (let i = 1; i < matching.length; i += 1) {
    const candidate = matching[i];
    if (!candidate) continue;
    const area = geoArea(candidate.feature);
    if (area > largestArea) {
      largestArea = area;
      mainFeature = candidate.feature;
    }
  }

  const [lon, lat] = geoCentroid(mainFeature);
  return toFixedCoords(lon, lat);
}
