import turfDistance from '@turf/distance';
import { point } from '@turf/helpers';

export interface MapProviderConfig {
  id: string;
  name: string;
  vectorStyleUrl: string;
  terrainDemUrl: string;
  terrainEncoding: 'terrarium' | 'mapbox';
  terrainMaxZoom: number;
  satelliteTileUrl: string;
  satelliteMaxZoom: number;
  attribution: string;
}

export const OPEN_MAP_PROVIDER: MapProviderConfig = {
  id: 'openfreemap-aws-esri',
  name: 'OpenFreeMap + AWS Terrain + Esri World Imagery',
  vectorStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
  terrainDemUrl: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
  terrainEncoding: 'terrarium',
  terrainMaxZoom: 15,
  satelliteTileUrl:
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  satelliteMaxZoom: 18,
  attribution:
    '© OpenStreetMap · OpenFreeMap · Terreno AWS/Mapzen · Satélite Esri World Imagery (Maxar, Earthstar Geographics)',
};

export function calculateDistanceKm(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
): number {
  return turfDistance(point([from.lon, from.lat]), point([to.lon, to.lat]), {
    units: 'kilometers',
  });
}

export function formatDistanceFromHome(km: number): string {
  const rounded = Math.round(km);
  if (rounded < 1) {
    const meters = Math.max(10, Math.round(km * 1000));
    return `${meters} m de casa`;
  }
  return `${new Intl.NumberFormat('pt-BR').format(rounded)} km de casa`;
}
