import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection, LineString, Point } from 'geojson';
import { TerraDraw, TerraDrawLineStringMode } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import { OPEN_MAP_PROVIDER } from '@/config/mapSources';
import { parsePinImageId, resolvePlacePinStyle } from '@/config/pinCatalog';
import { ALL_SUBDIVISION_FEATURES, WORLD_COUNTRY_FEATURES } from '@/data/geo/worldMapData';
import { deduplicateConsecutiveCoords, parseRouteLineFeature } from '@/db/routeLineActions';
import type { MapBounds, OsmMapPoi } from '@/services/overpassPoi';
import type { City, Country, Place, PlaceCategory, RouteLine, Subdivision } from '@/types/models';
import { classifyOsmTags } from '@/utils/osmPoiMapping';
import {
  ensurePinImageOnMap,
  registerDefaultPinImages,
  registerPlacePinImages,
} from '@/utils/mapPinRenderer';

if (typeof window !== 'undefined' && maplibreWorkerUrl) {
  try {
    maplibregl.setWorkerUrl(new URL(maplibreWorkerUrl, window.location.href).href);
  } catch {
    // Fallback em ambientes de teste sem URL válida
  }
}

export interface MapCameraTarget {
  nonce: number;
  lon: number;
  lat: number;
  zoom: number;
  pitch?: number;
}

export interface MapPitchCommand {
  nonce: number;
  pitch: number;
}

export interface EmptyMapClickPayload {
  lat: number;
  lon: number;
  title?: string;
  typeLabel?: string;
  suggestedCategory?: PlaceCategory;
}

interface ExploreMapCanvasProps {
  baseMode: 'mapa' | 'satelite';
  showMyCountries: boolean;
  showPlaces: boolean;
  showOsmPois?: boolean;
  showRoutes?: boolean;
  showTerrain: boolean;
  show3dBuildings: boolean;
  terrainExaggeration: number;
  countries: Country[];
  subdivisions: Subdivision[];
  cities: City[];
  places: Place[];
  osmPois?: OsmMapPoi[];
  routeLines?: RouteLine[];
  homeCoords: { lat: number; lon: number; nome: string };
  cameraTarget: MapCameraTarget | null;
  pitchCommand?: MapPitchCommand | null;
  movingPlaceId: string | null;
  drawingRoute?: boolean;
  drawingColor?: string;
  selectedPinCoords: { lat: number; lon: number } | null;
  onMapClickEmpty: (payload: EmptyMapClickPayload) => void;
  onSelectPlace: (placeId: string) => void;
  onSelectOsmPoi?: (poi: OsmMapPoi) => void;
  onViewportChange?: (viewport: { bounds: MapBounds; zoom: number }) => void;
  onProjectedPopupPointChange?: (pt: { x: number; y: number } | null) => void;
  onDraftRouteCoordsChange?: (coords: [number, number][]) => void;
}

const TERRAIN_MIN_ZOOM = 6.5;

type PaintValue<K extends keyof maplibregl.AllPaintProperties> = maplibregl.AllPaintProperties[K];

function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function enhanceVectorStyleDetails(map: maplibregl.Map): void {
  const layers = map.getStyle().layers ?? [];

  // 1. Traduzir rótulos de lugares, cidades, estados e países para português (name:pt)
  for (const layer of layers) {
    if (layer.type !== 'symbol') continue;
    const id = layer.id.toLowerCase();
    if (
      id.includes('shield') ||
      id.includes('one_way') ||
      id.includes('housenumber') ||
      id.includes('highway-name')
    ) {
      continue;
    }

    try {
      const currentField = map.getLayoutProperty(layer.id, 'text-field');
      if (currentField !== undefined) {
        map.setLayoutProperty(layer.id, 'text-field', [
          'coalesce',
          ['get', 'name:pt'],
          ['get', 'name:latin'],
          ['get', 'name'],
        ]);
      }
    } catch {
      // Silencia se a camada não suportar alteração de text-field
    }
  }

  // 2. Ajustar água para azul celeste consistente e manter paleta natural do estilo Liberty
  try {
    if (map.getLayer('water')) {
      map.setPaintProperty('water', 'fill-color', '#69B3F2');
    }
  } catch {
    // Camada opcional
  }
  try {
    if (map.getLayer('waterway_river')) {
      map.setPaintProperty('waterway_river', 'line-color', '#7DC0F5');
    }
  } catch {
    // Camada opcional
  }

  // 3. Antecipar prédios 3D preservando sombreamento padrão do estilo
  try {
    if (map.getLayer('building-3d')) {
      map.setLayerZoomRange('building-3d', 13.5, 24);
    }
  } catch {
    // Camada opcional
  }
}

export function ExploreMapCanvas({
  baseMode,
  showMyCountries,
  showPlaces,
  showOsmPois = false,
  showRoutes = true,
  showTerrain,
  show3dBuildings,
  terrainExaggeration,
  countries,
  subdivisions,
  cities,
  places,
  osmPois = [],
  routeLines = [],
  homeCoords,
  cameraTarget,
  pitchCommand = null,
  movingPlaceId,
  drawingRoute = false,
  drawingColor = '#15464E',
  selectedPinCoords,
  onMapClickEmpty,
  onSelectPlace,
  onSelectOsmPoi,
  onViewportChange,
  onProjectedPopupPointChange,
  onDraftRouteCoordsChange,
}: ExploreMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const terraDrawRef = useRef<TerraDraw | null>(null);
  const homeMarkerRef = useRef<maplibregl.Marker | null>(null);
  const tempMarkerRef = useRef<maplibregl.Marker | null>(null);
  const styleLoadedRef = useRef(false);
  const terrainActiveRef = useRef(false);
  const extrusionLayerIdsRef = useRef<string[]>([]);
  const popupRafRef = useRef<number | null>(null);
  const lastProjectedPopupRef = useRef<{ x: number; y: number } | null>(null);
  const initialHomeRef = useRef(homeCoords);

  const originalHybridStylesRef = useRef<{
    labels: Map<
      string,
      {
        textColor: PaintValue<'text-color'>;
        textHaloColor: PaintValue<'text-halo-color'>;
        textHaloWidth: PaintValue<'text-halo-width'>;
      }
    >;
    boundaries: Map<
      string,
      {
        lineColor: PaintValue<'line-color'>;
        lineOpacity: PaintValue<'line-opacity'>;
      }
    >;
  }>({
    labels: new Map(),
    boundaries: new Map(),
  });

  const [webglSupported] = useState(() => supportsWebGL());
  const [styleLoaded, setStyleLoaded] = useState(false);
  const [loadingMap, setLoadingMap] = useState(() => webglSupported);
  const [tileError, setTileError] = useState(false);

  const callbacksRef = useRef({
    onMapClickEmpty,
    onSelectPlace,
    onSelectOsmPoi,
    onViewportChange,
    onProjectedPopupPointChange,
    onDraftRouteCoordsChange,
  });
  useEffect(() => {
    callbacksRef.current = {
      onMapClickEmpty,
      onSelectPlace,
      onSelectOsmPoi,
      onViewportChange,
      onProjectedPopupPointChange,
      onDraftRouteCoordsChange,
    };
  }, [
    onMapClickEmpty,
    onSelectPlace,
    onSelectOsmPoi,
    onViewportChange,
    onProjectedPopupPointChange,
    onDraftRouteCoordsChange,
  ]);

  const selectedPinCoordsRef = useRef(selectedPinCoords);
  useEffect(() => {
    selectedPinCoordsRef.current = selectedPinCoords;
  }, [selectedPinCoords]);

  const movingPlaceIdRef = useRef(movingPlaceId);
  useEffect(() => {
    movingPlaceIdRef.current = movingPlaceId;
  }, [movingPlaceId]);

  const drawingRouteRef = useRef(drawingRoute);
  useEffect(() => {
    drawingRouteRef.current = drawingRoute;
  }, [drawingRoute]);

  const countriesGeoJson = useMemo<FeatureCollection>(() => {
    const statusByIso2 = new Map(countries.map((c) => [c.iso2, c.status]));
    return {
      type: 'FeatureCollection',
      features: WORLD_COUNTRY_FEATURES.filter((item) => item.iso2).map((item) => ({
        type: 'Feature',
        properties: {
          iso2: item.iso2,
          status: statusByIso2.get(item.iso2!) ?? 'nao_visitado',
        },
        geometry: item.feature.geometry,
      })),
    };
  }, [countries]);

  const subdivisionsGeoJson = useMemo<FeatureCollection>(() => {
    const statusById = new Map(subdivisions.map((s) => [s.id, s.status]));
    return {
      type: 'FeatureCollection',
      features: ALL_SUBDIVISION_FEATURES.map((item) => ({
        type: 'Feature',
        properties: {
          id: item.id,
          countryIso2: item.countryIso2,
          nome: item.nome,
          status: statusById.get(item.id) ?? 'nao_visitado',
        },
        geometry: item.feature.geometry,
      })),
    };
  }, [subdivisions]);

  const citiesGeoJson = useMemo<FeatureCollection<Point>>(() => {
    return {
      type: 'FeatureCollection',
      features: cities
        .filter(
          (c) =>
            typeof c.lat === 'number' &&
            typeof c.lon === 'number' &&
            (c.status === 'visitado' || c.status === 'explorado'),
        )
        .map((c) => ({
          type: 'Feature',
          properties: { id: c.id, nome: c.nome },
          geometry: { type: 'Point', coordinates: [c.lon!, c.lat!] },
        })),
    };
  }, [cities]);

  const placesGeoJson = useMemo<FeatureCollection<Point>>(() => {
    return {
      type: 'FeatureCollection',
      features: places
        .filter((p) => !p.isCasa)
        .map((p) => {
          const style = resolvePlacePinStyle(p);
          return {
            type: 'Feature',
            properties: {
              id: p.id,
              nome: p.nome,
              categoria: p.categoria,
              situacao: p.situacao,
              grupo: p.grupo ?? '',
              pinImageId: style.imageId,
              pinColor: style.color,
            },
            geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
          };
        }),
    };
  }, [places]);

  const placesRef = useRef(places);
  useEffect(() => {
    placesRef.current = places;
  }, [places]);

  const osmPoisGeoJson = useMemo<FeatureCollection<Point>>(() => {
    return {
      type: 'FeatureCollection',
      features: osmPois.map((poi) => ({
        type: 'Feature',
        properties: {
          id: poi.id,
          nome: poi.nome,
          typeLabel: poi.typeLabel,
          pinColor: poi.pinColor,
        },
        geometry: { type: 'Point', coordinates: [poi.lon, poi.lat] },
      })),
    };
  }, [osmPois]);

  const osmPoisRef = useRef(osmPois);
  useEffect(() => {
    osmPoisRef.current = osmPois;
  }, [osmPois]);

  const routesGeoJson = useMemo<FeatureCollection<LineString>>(() => {
    return {
      type: 'FeatureCollection',
      features: routeLines
        .map((r) => parseRouteLineFeature(r))
        .filter((f): f is NonNullable<typeof f> => f !== null),
    };
  }, [routeLines]);

  const dataRef = useRef({
    countriesGeoJson,
    subdivisionsGeoJson,
    citiesGeoJson,
    placesGeoJson,
    osmPoisGeoJson,
    routesGeoJson,
  });
  useEffect(() => {
    dataRef.current = {
      countriesGeoJson,
      subdivisionsGeoJson,
      citiesGeoJson,
      placesGeoJson,
      osmPoisGeoJson,
      routesGeoJson,
    };
  }, [
    countriesGeoJson,
    subdivisionsGeoJson,
    citiesGeoJson,
    placesGeoJson,
    osmPoisGeoJson,
    routesGeoJson,
  ]);

  const togglesRef = useRef({
    baseMode,
    showMyCountries,
    showPlaces,
    showOsmPois,
    showRoutes,
    showTerrain,
    show3dBuildings,
    terrainExaggeration,
  });
  useEffect(() => {
    togglesRef.current = {
      baseMode,
      showMyCountries,
      showPlaces,
      showOsmPois,
      showRoutes,
      showTerrain,
      show3dBuildings,
      terrainExaggeration,
    };
  }, [
    baseMode,
    showMyCountries,
    showPlaces,
    showOsmPois,
    showRoutes,
    showTerrain,
    show3dBuildings,
    terrainExaggeration,
  ]);

  const syncTerrainForCurrentZoom = (map: maplibregl.Map, forceUpdate = false) => {
    const shouldActivate =
      togglesRef.current.showTerrain &&
      map.getZoom() >= TERRAIN_MIN_ZOOM &&
      Boolean(map.getSource('aws-terrain'));

    if (!forceUpdate && shouldActivate === terrainActiveRef.current) {
      return;
    }

    try {
      if (shouldActivate) {
        map.setTerrain({
          source: 'aws-terrain',
          exaggeration: togglesRef.current.terrainExaggeration,
        });
        terrainActiveRef.current = true;
      } else if (terrainActiveRef.current || forceUpdate) {
        map.setTerrain(null);
        terrainActiveRef.current = false;
      }
    } catch {
      // Silencia se WebGL não suportar terrain
    }
  };

  useEffect(() => {
    const handleOnline = () => setTileError(false);
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  // Inicializar MapLibre GL
  useEffect(() => {
    if (!webglSupported || !containerRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: OPEN_MAP_PROVIDER.vectorStyleUrl,
        center: [initialHomeRef.current.lon, initialHomeRef.current.lat],
        zoom: 2.3,
        pitch: 14,
        attributionControl: false,
      });
    } catch {
      queueMicrotask(() => {
        setTileError(true);
        setLoadingMap(false);
      });
      return;
    }

    mapRef.current = map;
    styleLoadedRef.current = false;
    terrainActiveRef.current = false;

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      'top-right',
    );
    map.addControl(
      new maplibregl.GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: false,
      }),
      'top-right',
    );
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

    const emitProjectedPopup = (next: { x: number; y: number } | null) => {
      const prev = lastProjectedPopupRef.current;
      if (
        (prev === null && next === null) ||
        (prev !== null && next !== null && prev.x === next.x && prev.y === next.y)
      ) {
        return;
      }
      lastProjectedPopupRef.current = next;
      callbacksRef.current.onProjectedPopupPointChange?.(next);
    };

    const syncProjectedPopup = () => {
      const coords = selectedPinCoordsRef.current;
      if (!coords) {
        emitProjectedPopup(null);
        return;
      }
      if (popupRafRef.current !== null) return;
      popupRafRef.current = requestAnimationFrame(() => {
        popupRafRef.current = null;
        const currentCoords = selectedPinCoordsRef.current;
        if (!currentCoords) {
          emitProjectedPopup(null);
          return;
        }
        const pt = map.project([currentCoords.lon, currentCoords.lat]);
        emitProjectedPopup({ x: Math.round(pt.x), y: Math.round(pt.y) });
      });
    };

    map.on('style.load', () => {
      try {
        styleLoadedRef.current = true;
        setTileError(false);

        try {
          map.setProjection({ type: 'globe' });
        } catch {
          // Fallback silencioso
        }

        try {
          map.setSky({
            'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
          });
        } catch {
          // Fallback se sky não suportado
        }

        enhanceVectorStyleDetails(map);

        const styleSnapshot = map.getStyle();
        const layers = styleSnapshot.layers ?? [];
        const styleSources = styleSnapshot.sources ?? {};
        const vectorSourceKey = Object.keys(styleSources).find(
          (key) => styleSources[key]?.type === 'vector',
        );

        originalHybridStylesRef.current.labels.clear();
        originalHybridStylesRef.current.boundaries.clear();
        const extrusionIds: string[] = [];

        for (const layer of layers) {
          if (layer.type === 'fill-extrusion') {
            extrusionIds.push(layer.id);
          }
          if (layer.type === 'symbol' && layer.id !== 'places-cluster-count') {
            try {
              if (map.getLayoutProperty(layer.id, 'text-field') !== undefined) {
                originalHybridStylesRef.current.labels.set(layer.id, {
                  textColor: map.getPaintProperty(layer.id, 'text-color'),
                  textHaloColor: map.getPaintProperty(layer.id, 'text-halo-color'),
                  textHaloWidth: map.getPaintProperty(layer.id, 'text-halo-width'),
                });
              }
            } catch {
              // Camada sem propriedades editáveis de texto
            }
          } else if (
            layer.id === 'boundary_2' ||
            layer.id === 'boundary_3' ||
            layer.id === 'boundary_disputed'
          ) {
            try {
              originalHybridStylesRef.current.boundaries.set(layer.id, {
                lineColor: map.getPaintProperty(layer.id, 'line-color'),
                lineOpacity: map.getPaintProperty(layer.id, 'line-opacity'),
              });
            } catch {
              // Camada opcional
            }
          }
        }
        extrusionLayerIdsRef.current = extrusionIds;

        const underWaterAndRoadsId =
          layers.find((l) => l.id === 'waterway_tunnel' || l.id === 'water')?.id ??
          layers.find((l) => l.id.startsWith('road_'))?.id;
        const boundaryOrLabelId =
          layers.find((l) => l.id.startsWith('boundary_'))?.id ??
          layers.find((l) => l.id.startsWith('label_'))?.id;

        // Fonte Terreno DEM (AWS Terrarium)
        if (!map.getSource('aws-terrain')) {
          map.addSource('aws-terrain', {
            type: 'raster-dem',
            tiles: [OPEN_MAP_PROVIDER.terrainDemUrl],
            encoding: OPEN_MAP_PROVIDER.terrainEncoding,
            tileSize: 256,
            maxzoom: OPEN_MAP_PROVIDER.terrainMaxZoom,
            bounds: [-180, -85, 180, 85],
          });
        }

        // Sombreamento de relevo (hillshade) visível desde o zoom continental no modo Mapa
        if (!map.getLayer('atlas-hillshade')) {
          map.addLayer(
            {
              id: 'atlas-hillshade',
              type: 'hillshade',
              source: 'aws-terrain',
              minzoom: 2,
              layout: {
                visibility:
                  togglesRef.current.baseMode === 'mapa' && togglesRef.current.showTerrain
                    ? 'visible'
                    : 'none',
              },
              paint: {
                'hillshade-exaggeration': 0.55,
                'hillshade-illumination-direction': 315,
                'hillshade-shadow-color': '#465e53',
                'hillshade-highlight-color': '#f8faf6',
                'hillshade-accent-color': '#6d877a',
              },
            },
            underWaterAndRoadsId,
          );
        }

        // Satélite Esri World Imagery + relevo híbrido + malha viária principal abaixo de fronteiras e nomes
        if (!map.getSource('satellite-imagery')) {
          map.addSource('satellite-imagery', {
            type: 'raster',
            tiles: [OPEN_MAP_PROVIDER.satelliteTileUrl],
            tileSize: 256,
            maxzoom: OPEN_MAP_PROVIDER.satelliteMaxZoom,
            bounds: [-180, -85, 180, 85],
          });
          map.addLayer(
            {
              id: 'satellite-imagery-layer',
              type: 'raster',
              source: 'satellite-imagery',
              layout: {
                visibility: togglesRef.current.baseMode === 'satelite' ? 'visible' : 'none',
              },
              paint: {
                'raster-resampling': 'linear',
                'raster-saturation': 0.08,
                'raster-contrast': 0.06,
              },
            },
            boundaryOrLabelId,
          );
          map.addLayer(
            {
              id: 'atlas-satellite-hillshade',
              type: 'hillshade',
              source: 'aws-terrain',
              minzoom: 4,
              layout: {
                visibility:
                  togglesRef.current.baseMode === 'satelite' && togglesRef.current.showTerrain
                    ? 'visible'
                    : 'none',
              },
              paint: {
                'hillshade-exaggeration': 0.32,
                'hillshade-illumination-direction': 315,
                'hillshade-shadow-color': 'rgba(0, 0, 0, 0.45)',
                'hillshade-highlight-color': 'rgba(255, 255, 255, 0.22)',
                'hillshade-accent-color': 'rgba(0, 0, 0, 0.16)',
              },
            },
            boundaryOrLabelId,
          );
          if (vectorSourceKey) {
            map.addLayer(
              {
                id: 'atlas-satellite-roads',
                type: 'line',
                source: vectorSourceKey,
                'source-layer': 'transportation',
                minzoom: 10,
                filter: [
                  'match',
                  ['get', 'class'],
                  ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'],
                  true,
                  false,
                ],
                layout: {
                  visibility: togglesRef.current.baseMode === 'satelite' ? 'visible' : 'none',
                  'line-cap': 'round',
                  'line-join': 'round',
                },
                paint: {
                  'line-color': [
                    'match',
                    ['get', 'class'],
                    ['motorway', 'trunk'],
                    'rgba(255, 214, 128, 0.72)',
                    ['primary', 'secondary'],
                    'rgba(255, 244, 214, 0.56)',
                    'rgba(255, 255, 255, 0.34)',
                  ],
                  'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.7, 13, 1.4, 16, 2.6],
                },
              },
              boundaryOrLabelId,
            );
          }
        }

        // Meus países (preenchimento sincronizado + contorno sempre visível no globo)
        if (!map.getSource('atlas-countries-src')) {
          map.addSource('atlas-countries-src', {
            type: 'geojson',
            data: dataRef.current.countriesGeoJson,
          });
          map.addLayer(
            {
              id: 'atlas-countries-fill',
              type: 'fill',
              source: 'atlas-countries-src',
              layout: {
                visibility: togglesRef.current.showMyCountries ? 'visible' : 'none',
              },
              paint: {
                'fill-color': [
                  'match',
                  ['get', 'status'],
                  'desejo',
                  '#9e4b52',
                  'visitado',
                  '#d1a178',
                  'explorado',
                  '#aa6b44',
                  'rgba(0,0,0,0)',
                ],
                'fill-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  2,
                  ['match', ['get', 'status'], 'desejo', 0.2, 'visitado', 0.24, 'explorado', 0.3, 0],
                  6.5,
                  ['match', ['get', 'status'], 'desejo', 0.12, 'visitado', 0.16, 'explorado', 0.22, 0],
                  9.5,
                  0,
                ],
              },
            },
            underWaterAndRoadsId,
          );
        }

        // Subdivisões locais (27 estados BR + 4 nações UK)
        if (!map.getSource('atlas-subdivisions-src')) {
          map.addSource('atlas-subdivisions-src', {
            type: 'geojson',
            data: dataRef.current.subdivisionsGeoJson,
          });
          map.addLayer(
            {
              id: 'atlas-subdivisions-fill',
              type: 'fill',
              source: 'atlas-subdivisions-src',
              minzoom: 2.5,
              layout: {
                visibility: togglesRef.current.showMyCountries ? 'visible' : 'none',
              },
              paint: {
                'fill-color': [
                  'match',
                  ['get', 'status'],
                  'desejo',
                  '#9e4b52',
                  'visitado',
                  '#d1a178',
                  'explorado',
                  '#aa6b44',
                  'rgba(0,0,0,0)',
                ],
                'fill-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  2.5,
                  ['match', ['get', 'status'], 'desejo', 0.18, 'visitado', 0.22, 'explorado', 0.28, 0],
                  7,
                  ['match', ['get', 'status'], 'desejo', 0.1, 'visitado', 0.14, 'explorado', 0.18, 0],
                  9.5,
                  0,
                ],
              },
            },
            underWaterAndRoadsId,
          );
        }

        syncTerrainForCurrentZoom(map, true);

        // Prédios 3D (fallback se estilo não tiver building-3d)
        const hasBuildingExtrusion = extrusionIds.length > 0;
        if (vectorSourceKey && !hasBuildingExtrusion && !map.getLayer('atlas-3d-buildings')) {
          map.addLayer(
            {
              id: 'atlas-3d-buildings',
              source: vectorSourceKey,
              'source-layer': 'building',
              type: 'fill-extrusion',
              minzoom: 13,
              layout: {
                visibility: togglesRef.current.show3dBuildings ? 'visible' : 'none',
              },
              paint: {
                'fill-extrusion-color': '#dfd9cc',
                'fill-extrusion-height': [
                  'coalesce',
                  ['get', 'render_height'],
                  ['get', 'height'],
                  12,
                ],
                'fill-extrusion-base': [
                  'coalesce',
                  ['get', 'render_min_height'],
                  ['get', 'min_height'],
                  0,
                ],
                'fill-extrusion-opacity': 0.85,
              },
            },
            boundaryOrLabelId,
          );
        }

        // Cidades do Atlas 2D
        if (!map.getSource('atlas-cities-src')) {
          map.addSource('atlas-cities-src', {
            type: 'geojson',
            data: dataRef.current.citiesGeoJson,
          });
          map.addLayer({
            id: 'atlas-cities-dots',
            type: 'circle',
            source: 'atlas-cities-src',
            layout: {
              visibility: togglesRef.current.showMyCountries ? 'visible' : 'none',
            },
            paint: {
              'circle-radius': 5,
              'circle-color': '#123F46',
              'circle-stroke-color': '#FCF8EC',
              'circle-stroke-width': 1.5,
            },
          });
        }

        // Rotas desenhadas pelo usuário sincronizadas com o Atlas 2D
        if (!map.getSource('atlas-routes-src')) {
          map.addSource('atlas-routes-src', {
            type: 'geojson',
            data: dataRef.current.routesGeoJson,
          });
          const routesVis = togglesRef.current.showRoutes ? 'visible' : 'none';
          map.addLayer({
            id: 'atlas-routes-casing',
            type: 'line',
            source: 'atlas-routes-src',
            layout: {
              visibility: routesVis,
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': 'rgba(255, 255, 255, 0.85)',
              'line-width': 5.5,
            },
          });
          map.addLayer({
            id: 'atlas-routes-line',
            type: 'line',
            source: 'atlas-routes-src',
            layout: {
              visibility: routesVis,
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': ['coalesce', ['get', 'cor'], '#15464E'],
              'line-width': 3.5,
            },
          });
        }

        // POIs do OpenStreetMap sob demanda (abaixo dos pins salvos do usuário)
        if (!map.getSource('atlas-osm-pois-src')) {
          map.addSource('atlas-osm-pois-src', {
            type: 'geojson',
            data: dataRef.current.osmPoisGeoJson,
          });
          const osmVis = togglesRef.current.showOsmPois ? 'visible' : 'none';
          map.addLayer({
            id: 'atlas-osm-pois-circle',
            type: 'circle',
            source: 'atlas-osm-pois-src',
            minzoom: 10,
            layout: { visibility: osmVis },
            paint: {
              'circle-radius': 6,
              'circle-color': ['coalesce', ['get', 'pinColor'], '#1F6F78'],
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 1.75,
              'circle-opacity': 0.92,
            },
          });
          map.addLayer({
            id: 'atlas-osm-pois-label',
            type: 'symbol',
            source: 'atlas-osm-pois-src',
            minzoom: 11.5,
            layout: {
              visibility: osmVis,
              'text-field': ['get', 'nome'],
              'text-size': 11,
              'text-offset': [0, 1.15],
              'text-anchor': 'top',
              'text-max-width': 10,
              'text-optional': true,
            },
            paint: {
              'text-color': '#122427',
              'text-halo-color': 'rgba(255, 255, 255, 0.92)',
              'text-halo-width': 1.4,
            },
          });
        }

        // Lugares / Pins com cluster automático e sprites diferenciados
        if (!map.getSource('atlas-places-src')) {
          registerDefaultPinImages(map);
          registerPlacePinImages(map, placesRef.current);

          map.addSource('atlas-places-src', {
            type: 'geojson',
            data: dataRef.current.placesGeoJson,
            cluster: true,
            clusterMaxZoom: 11,
            clusterRadius: 42,
          });

          const placeVisibility = togglesRef.current.showPlaces ? 'visible' : 'none';

          map.addLayer({
            id: 'places-clusters',
            type: 'circle',
            source: 'atlas-places-src',
            filter: ['has', 'point_count'],
            layout: { visibility: placeVisibility },
            paint: {
              'circle-color': '#123B41',
              'circle-radius': ['step', ['get', 'point_count'], 15, 10, 20, 30, 25],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#ffffff',
            },
          });

          map.addLayer({
            id: 'places-cluster-count',
            type: 'symbol',
            source: 'atlas-places-src',
            filter: ['has', 'point_count'],
            layout: {
              visibility: placeVisibility,
              'text-field': ['get', 'point_count_abbreviated'],
              'text-font': ['Noto Sans Bold'],
              'text-size': 12,
            },
            paint: {
              'text-color': '#ffffff',
            },
          });

          map.addLayer({
            id: 'places-unclustered',
            type: 'symbol',
            source: 'atlas-places-src',
            filter: ['!', ['has', 'point_count']],
            layout: {
              visibility: placeVisibility,
              'icon-image': ['get', 'pinImageId'],
              'icon-size': 0.88,
              'icon-anchor': 'bottom',
              'icon-allow-overlap': true,
            },
          });
        }

        setStyleLoaded(true);
      } catch (err) {
        console.warn('[ExploreMapCanvas] Falha ao configurar camadas do mapa:', err);
        setTileError(true);
      } finally {
        setLoadingMap(false);
      }
    });

    map.on('click', 'places-clusters', async (e) => {
      if (movingPlaceIdRef.current || drawingRouteRef.current) return;
      const feature = e.features?.[0];
      if (!feature) return;
      const clusterId = feature.properties?.cluster_id as number | undefined;
      const source = map.getSource('atlas-places-src') as maplibregl.GeoJSONSource | undefined;
      if (!source || clusterId === undefined) return;
      try {
        const zoom = await source.getClusterExpansionZoom(clusterId);
        const coords = (feature.geometry as Point).coordinates as [number, number];
        map.easeTo({ center: coords, zoom });
      } catch {
        // Fonte pode ter sido recarregada durante o clique
      }
    });

    map.on('click', 'places-unclustered', (e) => {
      if (movingPlaceIdRef.current || drawingRouteRef.current) return;
      const feature = e.features?.[0];
      const id = feature?.properties?.id as string | undefined;
      if (id) {
        callbacksRef.current.onSelectPlace(id);
      }
    });

    const emitViewport = () => {
      const b = map.getBounds();
      callbacksRef.current.onViewportChange?.({
        bounds: {
          south: b.getSouth(),
          west: b.getWest(),
          north: b.getNorth(),
          east: b.getEast(),
        },
        zoom: map.getZoom(),
      });
    };

    map.on('click', 'atlas-osm-pois-circle', (e) => {
      if (movingPlaceIdRef.current || drawingRouteRef.current) return;
      const feature = e.features?.[0];
      const id = feature?.properties?.id as string | undefined;
      if (!id) return;
      const found = osmPoisRef.current.find((p) => p.id === id);
      if (found) callbacksRef.current.onSelectOsmPoi?.(found);
    });

    map.on('click', 'atlas-osm-pois-label', (e) => {
      if (movingPlaceIdRef.current || drawingRouteRef.current) return;
      const feature = e.features?.[0];
      const id = feature?.properties?.id as string | undefined;
      if (!id) return;
      const found = osmPoisRef.current.find((p) => p.id === id);
      if (found) callbacksRef.current.onSelectOsmPoi?.(found);
    });

    for (const layerId of [
      'places-clusters',
      'places-unclustered',
      'atlas-osm-pois-circle',
      'atlas-osm-pois-label',
    ]) {
      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = movingPlaceIdRef.current ? 'crosshair' : 'pointer';
      });
      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = movingPlaceIdRef.current ? 'crosshair' : '';
      });
    }

    map.on('styleimagemissing', (ev) => {
      const parsed = parsePinImageId(ev.id);
      if (parsed) {
        ensurePinImageOnMap(map, parsed.color, parsed.icon);
      }
    });

    map.on('load', () => {
      styleLoadedRef.current = true;
      setTileError(false);
      setLoadingMap(false);
      emitViewport();
    });

    map.on('moveend', emitViewport);

    map.on('zoom', () => {
      syncTerrainForCurrentZoom(map);
    });

    map.on('click', (e) => {
      if (drawingRouteRef.current) return;
      if (!movingPlaceIdRef.current) {
        const hitLayers = [
          'places-clusters',
          'places-unclustered',
          'atlas-osm-pois-circle',
          'atlas-osm-pois-label',
        ].filter((id) => map.getLayer(id));
        const features = map.queryRenderedFeatures(e.point, { layers: hitLayers });
        if (features.length > 0) return;

        // Verifica POIs e áreas naturais nativos do estilo vetorial próximos ao clique
        const candidateLayers = (map.getStyle().layers ?? [])
          .filter((l) => {
            const lid = l.id.toLowerCase();
            return (
              l.type === 'symbol' &&
              (lid.includes('poi') ||
                lid.includes('park') ||
                lid.includes('peak') ||
                lid.includes('mountain') ||
                lid.includes('water') ||
                lid.includes('aerodrome') ||
                lid.includes('airport'))
            );
          })
          .map((l) => l.id);

        if (candidateLayers.length > 0) {
          const box: [maplibregl.PointLike, maplibregl.PointLike] = [
            [e.point.x - 8, e.point.y - 8],
            [e.point.x + 8, e.point.y + 8],
          ];
          const vectorPois = map.queryRenderedFeatures(box, { layers: candidateLayers });
          const firstWithName = vectorPois.find((f) => {
            const props = f.properties as Record<string, unknown> | undefined;
            return Boolean(props?.['name:pt'] || props?.name);
          });
          if (firstWithName) {
            const props = (firstWithName.properties ?? {}) as Record<string, unknown>;
            const title = String(props['name:pt'] || props.name || '').trim();
            const cls = classifyOsmTags({
              className: typeof props.class === 'string' ? props.class : undefined,
              subclass: typeof props.subclass === 'string' ? props.subclass : undefined,
            });
            const geomCoords =
              firstWithName.geometry.type === 'Point'
                ? (firstWithName.geometry.coordinates as [number, number])
                : null;
            callbacksRef.current.onMapClickEmpty({
              lat: Number((geomCoords ? geomCoords[1] : e.lngLat.lat).toFixed(5)),
              lon: Number((geomCoords ? geomCoords[0] : e.lngLat.lng).toFixed(5)),
              title: title || undefined,
              typeLabel: cls.typeLabel !== 'Local' ? cls.typeLabel : undefined,
              suggestedCategory: cls.suggestedCategory,
            });
            return;
          }
        }
      }
      callbacksRef.current.onMapClickEmpty({
        lat: Number(e.lngLat.lat.toFixed(5)),
        lon: Number(e.lngLat.lng.toFixed(5)),
      });
    });

    map.on('move', syncProjectedPopup);

    map.on('error', () => {
      if (!navigator.onLine || !styleLoadedRef.current) {
        setLoadingMap(false);
        setTileError(true);
      }
    });

    return () => {
      if (popupRafRef.current !== null) {
        cancelAnimationFrame(popupRafRef.current);
        popupRafRef.current = null;
      }
      if (terraDrawRef.current) {
        try {
          terraDrawRef.current.stop();
        } catch {
          // Silencia erro ao parar TerraDraw na desmontagem
        }
        terraDrawRef.current = null;
      }
      homeMarkerRef.current?.remove();
      homeMarkerRef.current = null;
      tempMarkerRef.current?.remove();
      tempMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      styleLoadedRef.current = false;
      terrainActiveRef.current = false;
      setStyleLoaded(false);
    };
  }, [webglSupported]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = movingPlaceId ? 'crosshair' : '';
  }, [movingPlaceId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;
    (map.getSource('atlas-countries-src') as maplibregl.GeoJSONSource | undefined)?.setData(
      countriesGeoJson,
    );
  }, [countriesGeoJson, styleLoaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;
    (map.getSource('atlas-subdivisions-src') as maplibregl.GeoJSONSource | undefined)?.setData(
      subdivisionsGeoJson,
    );
  }, [subdivisionsGeoJson, styleLoaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;
    (map.getSource('atlas-cities-src') as maplibregl.GeoJSONSource | undefined)?.setData(
      citiesGeoJson,
    );
  }, [citiesGeoJson, styleLoaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;
    registerPlacePinImages(map, places);
    (map.getSource('atlas-places-src') as maplibregl.GeoJSONSource | undefined)?.setData(
      placesGeoJson,
    );
  }, [places, placesGeoJson, styleLoaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;
    (map.getSource('atlas-osm-pois-src') as maplibregl.GeoJSONSource | undefined)?.setData(
      osmPoisGeoJson,
    );
  }, [osmPoisGeoJson, styleLoaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;
    (map.getSource('atlas-routes-src') as maplibregl.GeoJSONSource | undefined)?.setData(
      routesGeoJson,
    );
  }, [routesGeoJson, styleLoaded]);

  // Modo desenho interativo de rotas via TerraDraw
  useEffect(() => {
    const map = mapRef.current;
    if (!webglSupported || !styleLoaded || !map || !drawingRoute) {
      if (terraDrawRef.current) {
        try {
          terraDrawRef.current.stop();
        } catch {
          // Silencia erro ao encerrar TerraDraw
        }
        terraDrawRef.current = null;
      }
      return;
    }

    let draw: TerraDraw | null = null;
    try {
      const lineColor = (
        /^#[0-9a-fA-F]{6}$/.test(drawingColor) ? drawingColor : '#15464E'
      ) as `#${string}`;
      draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawLineStringMode({
            styles: {
              lineStringColor: lineColor,
              lineStringWidth: 3.5,
            },
          }),
        ],
      });
      draw.start();
      draw.setMode('linestring');
      terraDrawRef.current = draw;

      const syncSnapshotCoords = () => {
        if (!draw) return;
        const snapshot = draw.getSnapshot();
        const lineFeatures = snapshot.filter((f) => f.geometry.type === 'LineString');
        const last = lineFeatures[lineFeatures.length - 1];
        if (!last || last.geometry.type !== 'LineString') {
          callbacksRef.current.onDraftRouteCoordsChange?.([]);
          return;
        }
        const rawCoords = (last.geometry.coordinates as [number, number][]).map(
          ([lon, lat]) => [lon, lat] as [number, number],
        );
        callbacksRef.current.onDraftRouteCoordsChange?.(deduplicateConsecutiveCoords(rawCoords));
      };

      draw.on('change', syncSnapshotCoords);
      draw.on('finish', syncSnapshotCoords);
    } catch {
      // Fallback silencioso se o ambiente não suportar adapter WebGL
    }

    return () => {
      if (draw) {
        try {
          draw.stop();
        } catch {
          // Silencia erro na desmontagem
        }
      }
      if (terraDrawRef.current === draw) {
        terraDrawRef.current = null;
      }
    };
  }, [drawingRoute, styleLoaded, webglSupported]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const draw = terraDrawRef.current;
    if (!draw || !drawingRoute) return;
    const lineColor = (
      /^#[0-9a-fA-F]{6}$/.test(drawingColor) ? drawingColor : '#15464E'
    ) as `#${string}`;
    try {
      draw.updateModeOptions('linestring', {
        styles: {
          lineStringColor: lineColor,
          lineStringWidth: 3.5,
        },
      });
    } catch {
      // Silencia se modo ainda não registrado
    }
  }, [drawingColor, drawingRoute]);

  // Sincronizar visibilidade das camadas e contraste híbrido no modo satélite
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoaded) return;

    const isSatelite = baseMode === 'satelite';
    const satVis = isSatelite ? 'visible' : 'none';

    for (const id of ['satellite-imagery-layer', 'atlas-satellite-roads']) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', satVis);
      }
    }

    if (map.getLayer('atlas-satellite-hillshade')) {
      map.setLayoutProperty(
        'atlas-satellite-hillshade',
        'visibility',
        isSatelite && showTerrain ? 'visible' : 'none',
      );
    }

    const countryVis = showMyCountries ? 'visible' : 'none';
    for (const id of ['atlas-countries-fill', 'atlas-subdivisions-fill', 'atlas-cities-dots']) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', countryVis);
      }
    }

    const placesVis = showPlaces ? 'visible' : 'none';
    for (const id of ['places-clusters', 'places-cluster-count', 'places-unclustered']) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', placesVis);
      }
    }

    const osmPoisVis = showOsmPois ? 'visible' : 'none';
    for (const id of ['atlas-osm-pois-circle', 'atlas-osm-pois-label']) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', osmPoisVis);
      }
    }

    const routesVis = showRoutes ? 'visible' : 'none';
    for (const id of ['atlas-routes-casing', 'atlas-routes-line']) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', routesVis);
      }
    }

    if (map.getLayer('atlas-3d-buildings')) {
      map.setLayoutProperty(
        'atlas-3d-buildings',
        'visibility',
        show3dBuildings ? 'visible' : 'none',
      );
    }
    for (const layerId of extrusionLayerIdsRef.current) {
      if (layerId !== 'atlas-3d-buildings' && map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', show3dBuildings ? 'visible' : 'none');
      }
    }

    if (map.getLayer('atlas-hillshade')) {
      map.setLayoutProperty(
        'atlas-hillshade',
        'visibility',
        !isSatelite && showTerrain ? 'visible' : 'none',
      );
    }

    const { labels, boundaries } = originalHybridStylesRef.current;
    for (const [layerId, original] of labels.entries()) {
      if (!map.getLayer(layerId)) continue;
      try {
        if (isSatelite) {
          map.setPaintProperty(layerId, 'text-color', '#FFFFFF');
          map.setPaintProperty(layerId, 'text-halo-color', 'rgba(10, 20, 24, 0.88)');
          map.setPaintProperty(layerId, 'text-halo-width', 1.6);
        } else {
          map.setPaintProperty(layerId, 'text-color', original.textColor);
          map.setPaintProperty(layerId, 'text-halo-color', original.textHaloColor);
          map.setPaintProperty(layerId, 'text-halo-width', original.textHaloWidth);
        }
      } catch {
        // Silencia se camada não suportar alteração dinâmica
      }
    }

    for (const [layerId, original] of boundaries.entries()) {
      if (!map.getLayer(layerId)) continue;
      try {
        if (isSatelite) {
          if (layerId === 'boundary_2') {
            map.setPaintProperty(layerId, 'line-color', 'rgba(255, 255, 255, 0.78)');
            map.setPaintProperty(layerId, 'line-opacity', 0.85);
          } else {
            map.setPaintProperty(layerId, 'line-color', 'rgba(255, 255, 255, 0.45)');
            map.setPaintProperty(layerId, 'line-opacity', 0.75);
          }
        } else {
          map.setPaintProperty(layerId, 'line-color', original.lineColor);
          map.setPaintProperty(layerId, 'line-opacity', original.lineOpacity);
        }
      } catch {
        // Camada opcional
      }
    }

    syncTerrainForCurrentZoom(map, true);
  }, [
    styleLoaded,
    baseMode,
    showMyCountries,
    showPlaces,
    showOsmPois,
    showRoutes,
    showTerrain,
    show3dBuildings,
    terrainExaggeration,
  ]);

  // Marcador verde da "Minha casa" (atualizado in-place quando já criado)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (homeMarkerRef.current) {
      homeMarkerRef.current.setLngLat([homeCoords.lon, homeCoords.lat]);
      homeMarkerRef.current.getElement().title = `Minha casa: ${homeCoords.nome}`;
      homeMarkerRef.current.getElement().setAttribute('aria-label', `Minha casa: ${homeCoords.nome}`);
      return;
    }

    const el = document.createElement('div');
    el.className =
      'flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#1F6F78] text-white shadow-md';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `Minha casa: ${homeCoords.nome}`);
    el.title = `Minha casa: ${homeCoords.nome}`;
    el.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>';

    homeMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([homeCoords.lon, homeCoords.lat])
      .addTo(map);
  }, [homeCoords.lat, homeCoords.lon, homeCoords.nome, styleLoaded]);

  // Marcador temporário / selecionado e projeção do popover
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    tempMarkerRef.current?.remove();
    tempMarkerRef.current = null;

    if (!selectedPinCoords) {
      lastProjectedPopupRef.current = null;
      callbacksRef.current.onProjectedPopupPointChange?.(null);
      return;
    }

    const el = document.createElement('div');
    el.className =
      'h-4 w-4 rounded-full border-2 border-white bg-[#165A62] shadow-md ring-4 ring-[#165A62]/30';
    tempMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([selectedPinCoords.lon, selectedPinCoords.lat])
      .addTo(map);

    const pt = map.project([selectedPinCoords.lon, selectedPinCoords.lat]);
    const rounded = { x: Math.round(pt.x), y: Math.round(pt.y) };
    lastProjectedPopupRef.current = rounded;
    callbacksRef.current.onProjectedPopupPointChange?.(rounded);
  }, [selectedPinCoords]);

  // Voar câmera quando `cameraTarget` mudar
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraTarget) return;

    map.flyTo({
      center: [cameraTarget.lon, cameraTarget.lat],
      zoom: cameraTarget.zoom,
      pitch: cameraTarget.pitch ?? map.getPitch(),
      duration: 950,
    });
  }, [cameraTarget]);

  // Alternar inclinação 3D (Vista 3D) preservando centro e zoom atuais
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pitchCommand) return;
    map.easeTo({ pitch: pitchCommand.pitch, duration: 500 });
  }, [pitchCommand]);

  const handleRetryMap = () => {
    const map = mapRef.current;
    if (!map) return;
    setTileError(false);
    setLoadingMap(true);
    try {
      if (!styleLoadedRef.current) {
        map.setStyle(OPEN_MAP_PROVIDER.vectorStyleUrl);
      } else {
        map.triggerRepaint();
        setLoadingMap(false);
      }
    } catch {
      setTileError(true);
      setLoadingMap(false);
    }
  };

  if (!webglSupported) {
    return (
      <div
        role="region"
        aria-label="Mapa interativo 3D indisponível sem WebGL"
        className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-[var(--border-card)] bg-[#113C42] p-6 text-center text-white"
      >
        <p className="font-serif text-xl font-semibold">Visualização 3D requer WebGL</p>
        <p className="mt-2 max-w-md text-xs text-white/80">
          Seu navegador ou ambiente atual está sem aceleração WebGL. Você ainda pode buscar
          lugares, editar pins e gerenciar sua lista pelo painel lateral ao lado.
        </p>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Mapa interativo 3D"
      className="relative h-full min-h-[460px] w-full overflow-hidden rounded-2xl border border-[var(--border-card)] bg-[#113C42]"
    >
      <div ref={containerRef} className="h-full w-full" />

      {loadingMap && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#113C42]/70 text-white"
        >
          <div className="flex items-center gap-2.5 rounded-full bg-[#122427]/90 px-4 py-2 text-xs shadow-lg">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            <span>Carregando o mapa…</span>
          </div>
        </div>
      )}

      {tileError && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#122427]/92 px-3 py-2 text-xs text-white shadow-md"
        >
          <span>
            Tiles de mapa indisponíveis no momento (offline ou erro de rede). Seus pins salvos
            continuam disponíveis no painel lateral.
          </span>
          <button
            type="button"
            onClick={handleRetryMap}
            className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium hover:bg-white/25 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  );
}
