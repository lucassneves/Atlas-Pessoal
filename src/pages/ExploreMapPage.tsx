import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, MapPin, Move, Search, Spline, X } from 'lucide-react';
import slugify from 'slugify';
import { toast } from 'sonner';
import { getCountryCentroid } from '@/data/geo/worldMapData';
import { createCity } from '@/db/atlasActions';
import {
  deletePlace,
  movePlaceCoordinates,
  restorePlace,
  setHomeLocation,
} from '@/db/placeActivityActions';
import {
  ROUTE_COLOR_SWATCHES,
  buildRouteLineGeoJson,
  calculateRouteDistanceKm,
  deleteRouteLine,
  parseRouteLineFeature,
  restoreRouteLine,
  saveRouteLine,
} from '@/db/routeLineActions';
import { downloadTextFile } from '@/services/exportService';
import { reverseGeocodePoint, type GeocodingResult } from '@/services/geocoding';
import {
  OSM_POI_MIN_ZOOM,
  fetchOsmPoisInBounds,
  type MapBounds,
  type OsmMapPoi,
} from '@/services/overpassPoi';
import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import {
  ExploreMapCanvas,
  type EmptyMapClickPayload,
  type MapCameraTarget,
  type MapPitchCommand,
} from '@/components/map/ExploreMapCanvas';
import { PlaceFormModal } from '@/components/places/PlaceFormModal';
import { PlacePinBadge } from '@/components/places/PlacePinBadge';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { MapPopup } from '@/pages/explore/components/MapPopup';
import { MapToolbar } from '@/pages/explore/components/MapToolbar';
import { PlacesTab } from '@/pages/explore/components/PlacesTab';
import { RoutesTab } from '@/pages/explore/components/RoutesTab';
import { useExploreData } from '@/pages/explore/hooks/useExploreData';
import { usePlaceFilters } from '@/pages/explore/hooks/usePlaceFilters';
import { usePlaceSearch } from '@/pages/explore/hooks/usePlaceSearch';
import type { ActivePointDraft } from '@/pages/explore/types';
import type { Place, PlaceCategory, RouteLine } from '@/types/models';
import { cn } from '@/utils/cn';

export function ExploreMapPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const runUndoableDelete = useUndoableDelete();
  const nonceRef = useRef(0);
  const nextNonce = () => {
    nonceRef.current += 1;
    return nonceRef.current;
  };
  const appliedParamsKeyRef = useRef<string | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);

  const {
    countries,
    subdivisions,
    cities,
    places,
    placesLoaded,
    trips,
    destinations,
    activities,
    routeLines,
    homeCoords,
    countryByIso2,
    cityById,
    tripById,
    activityById,
  } = useExploreData();

  const {
    tripFilter,
    setTripFilter,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    groupFilter,
    setGroupFilter,
    groupBy,
    setGroupBy,
    availableGroups,
    categoryCounts,
    hasActiveFilters,
    filteredPlaces,
    groupedPlaceSections,
    clearFilters,
  } = usePlaceFilters(places, cityById, countryByIso2);

  const {
    searchQuery,
    setSearchQuery,
    searching,
    searchResults,
    setSearchResults,
    handleSearchSubmit,
  } = usePlaceSearch();

  // Controles de camada do mapa 3D
  const [baseMode, setBaseMode] = useState<'mapa' | 'satelite'>('mapa');
  const [showMyCountries, setShowMyCountries] = useState(true);
  const [showPlaces, setShowPlaces] = useState(true);
  const [showOsmPois, setShowOsmPois] = useState(false);
  const [loadingOsmPois, setLoadingOsmPois] = useState(false);
  const [osmPois, setOsmPois] = useState<OsmMapPoi[]>([]);
  const [mapViewport, setMapViewport] = useState<{ bounds: MapBounds; zoom: number } | null>(null);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showTerrain, setShowTerrain] = useState(true);
  const [show3dBuildings, setShow3dBuildings] = useState(true);
  const [view3dEnabled, setView3dEnabled] = useState(false);
  const [pitchCommand, setPitchCommand] = useState<MapPitchCommand | null>(null);
  const [terrainExaggeration, setTerrainExaggeration] = useState(1.4);
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);

  // Desenho de rotas
  const [drawingRoute, setDrawingRoute] = useState(false);
  const [draftRouteCoords, setDraftRouteCoords] = useState<[number, number][]>([]);
  const [draftRouteName, setDraftRouteName] = useState('');
  const [draftRouteColor, setDraftRouteColor] = useState<string>(ROUTE_COLOR_SWATCHES[0]);
  const [draftRouteTripId, setDraftRouteTripId] = useState('');
  const [draftRouteDate, setDraftRouteDate] = useState('');
  const [savingRoute, setSavingRoute] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'lugares' | 'rotas'>('lugares');
  const [legendOpen, setLegendOpen] = useState(false);

  // Estado de seleção e popovers no mapa
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [emptyPointDraft, setEmptyPointDraft] = useState<ActivePointDraft | null>(null);
  const [movingPlaceId, setMovingPlaceId] = useState<string | null>(null);
  const [cameraTarget, setCameraTarget] = useState<MapCameraTarget | null>(null);
  const [popupScreenPos, setPopupScreenPos] = useState<{ x: number; y: number } | null>(null);

  // Modal Editar / Novo lugar
  const [placeModalState, setPlaceModalState] = useState<{
    open: boolean;
    place?: Place | null;
    coords?: { lat: number; lon: number };
    countryIso2?: string;
    cityName?: string;
    name?: string;
    category?: PlaceCategory;
    horarioGeral?: string;
    link?: string;
    tripId?: string;
  }>({ open: false });

  useEffect(() => {
    return () => {
      reverseAbortRef.current?.abort();
    };
  }, []);

  // Carregamento sob demanda de POIs públicos (OpenStreetMap / Overpass)
  useEffect(() => {
    if (!showOsmPois || !mapViewport || mapViewport.zoom < OSM_POI_MIN_ZOOM) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoadingOsmPois(true);
      void fetchOsmPoisInBounds(mapViewport.bounds, mapViewport.zoom, {
        signal: controller.signal,
      })
        .then((items) => {
          if (!controller.signal.aborted) {
            setOsmPois(items);
          }
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          toast.info('Não foi possível carregar os pontos do OpenStreetMap nesta área.');
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoadingOsmPois(false);
          }
        });
    }, 550);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [showOsmPois, mapViewport]);

  const visibleOsmPois = useMemo(() => {
    if (
      !showOsmPois ||
      !mapViewport ||
      mapViewport.zoom < OSM_POI_MIN_ZOOM ||
      osmPois.length === 0
    ) {
      return [];
    }
    const saved = places.filter((p) => !p.isCasa);
    return osmPois.filter(
      (poi) =>
        !saved.some((p) => Math.hypot(p.lat - poi.lat, p.lon - poi.lon) < 0.0004),
    );
  }, [showOsmPois, mapViewport, osmPois, places]);

  // Sincronizar query params iniciais (?placeId, ?lat&lon&label, ?pais, ?tripId) uma única vez por URL
  useEffect(() => {
    const key = searchParams.toString();
    if (!key || appliedParamsKeyRef.current === key) return;

    const placeIdParam = searchParams.get('placeId');
    const latParam = searchParams.get('lat');
    const lonParam = searchParams.get('lon');
    const labelParam = searchParams.get('label');
    const paisParam = searchParams.get('pais');
    const tripIdParam = searchParams.get('tripId');

    if ((placeIdParam || tripIdParam) && !placesLoaded) return;

    appliedParamsKeyRef.current = key;

    if (tripIdParam) {
      setTripFilter(tripIdParam);
    }

    if (placeIdParam) {
      const target = places.find((p) => p.id === placeIdParam);
      if (target) {
        setEmptyPointDraft(null);
        setSelectedPlaceId(target.id);
        setCameraTarget({
          nonce: nextNonce(),
          lat: target.lat,
          lon: target.lon,
          zoom: 15,
          pitch: 48,
        });
      }
      return;
    }

    if (latParam && lonParam) {
      const parsedLat = Number(latParam);
      const parsedLon = Number(lonParam);
      if (
        !Number.isNaN(parsedLat) &&
        !Number.isNaN(parsedLon) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLon >= -180 &&
        parsedLon <= 180
      ) {
        setSelectedPlaceId(null);
        setEmptyPointDraft({
          lat: Number(parsedLat.toFixed(5)),
          lon: Number(parsedLon.toFixed(5)),
          title: labelParam || undefined,
        });
        setCameraTarget({
          nonce: nextNonce(),
          lat: parsedLat,
          lon: parsedLon,
          zoom: 15,
          pitch: 45,
        });
        return;
      }
    }

    if (tripIdParam) {
      const firstTripPlace = places.find((p) => !p.isCasa && p.tripId === tripIdParam);
      if (firstTripPlace) {
        setCameraTarget({
          nonce: nextNonce(),
          lat: firstTripPlace.lat,
          lon: firstTripPlace.lon,
          zoom: 11,
          pitch: 35,
        });
      }
      return;
    }

    if (paisParam) {
      const centroid = getCountryCentroid(paisParam.toUpperCase());
      if (centroid) {
        setCameraTarget({
          nonce: nextNonce(),
          lat: centroid.lat,
          lon: centroid.lon,
          zoom: 4.5,
          pitch: 18,
        });
      }
    }
  }, [searchParams, places, placesLoaded, setTripFilter]);

  const selectedPlace = useMemo(
    () => (selectedPlaceId ? places.find((p) => p.id === selectedPlaceId) ?? null : null),
    [places, selectedPlaceId],
  );

  const selectedPinCoords = useMemo(() => {
    if (selectedPlace) return { lat: selectedPlace.lat, lon: selectedPlace.lon };
    if (emptyPointDraft) return { lat: emptyPointDraft.lat, lon: emptyPointDraft.lon };
    return null;
  }, [selectedPlace, emptyPointDraft]);

  const handleSelectSearchResult = (res: GeocodingResult) => {
    setSelectedPlaceId(null);
    setEmptyPointDraft({
      lat: res.lat,
      lon: res.lon,
      title: res.nome,
      countryIso2: res.countryIso2,
      countryName: res.subtitulo,
      cityName: res.city ?? res.nome,
      typeLabel: res.typeLabel,
      suggestedCategory: res.suggestedCategory,
      openingHours: res.openingHours,
      website: res.website,
    });
    setCameraTarget({
      nonce: nextNonce(),
      lat: res.lat,
      lon: res.lon,
      zoom: 13.5,
      pitch: 42,
    });
  };

  const enrichDraftWithReverseGeocode = async (lat: number, lon: number) => {
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    try {
      const rev = await reverseGeocodePoint(lat, lon, { signal: controller.signal });
      if (rev && !controller.signal.aborted) {
        setEmptyPointDraft((prev) =>
          prev && prev.lat === lat && prev.lon === lon
            ? {
                ...prev,
                title: prev.title || rev.name,
                typeLabel: prev.typeLabel || rev.typeLabel,
                suggestedCategory: prev.suggestedCategory || rev.suggestedCategory,
                countryIso2: prev.countryIso2 || rev.countryIso2,
                countryName: prev.countryName || rev.countryName,
                cityName: prev.cityName || rev.city,
              }
            : prev,
        );
      }
    } catch {
      // Falha silenciosa offline na geocodificação reversa
    }
  };

  const handleSelectOsmPoi = (poi: OsmMapPoi) => {
    setSelectedPlaceId(null);
    setEmptyPointDraft({
      lat: poi.lat,
      lon: poi.lon,
      title: poi.nome,
      typeLabel: poi.typeLabel,
      suggestedCategory: poi.suggestedCategory,
      openingHours: poi.openingHours,
      website: poi.website,
    });
    void enrichDraftWithReverseGeocode(poi.lat, poi.lon);
  };

  const handleMapClickEmpty = async (payload: EmptyMapClickPayload) => {
    if (movingPlaceId) {
      try {
        await movePlaceCoordinates(movingPlaceId, payload.lat, payload.lon);
        toast.success('Pin movido para a nova posição.');
        setSelectedPlaceId(movingPlaceId);
        setMovingPlaceId(null);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Erro ao mover o pin.');
      }
      return;
    }

    setSelectedPlaceId(null);
    setEmptyPointDraft({
      lat: payload.lat,
      lon: payload.lon,
      title: payload.title,
      typeLabel: payload.typeLabel,
      suggestedCategory: payload.suggestedCategory,
    });

    await enrichDraftWithReverseGeocode(payload.lat, payload.lon);
  };

  const handleSaveAsHome = async (draft: ActivePointDraft) => {
    const label = draft.cityName || draft.title || draft.countryName || 'Minha casa';
    try {
      await setHomeLocation(draft.lat, draft.lon, label);
      setEmptyPointDraft(null);
      toast.success(`"${label}" definida como sua casa.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao definir localização da casa.');
    }
  };

  const handleQuickSaveCity = async (draft: ActivePointDraft) => {
    const cityName = draft.cityName || draft.title;
    if (!cityName || !draft.countryIso2) {
      toast.info('Use "Marcar pin" para informar país e nome da cidade manualmente.');
      return;
    }
    try {
      await createCity({
        countryIso2: draft.countryIso2,
        nome: cityName,
        tipo: 'Cidade',
        status: 'visitado',
        lat: draft.lat,
        lon: draft.lon,
      });
      setEmptyPointDraft(null);
      toast.success(`Cidade "${cityName}" marcada no seu atlas.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao marcar cidade.');
    }
  };

  const handleDeleteSelectedPlace = async (place: Place) => {
    const deleted = await runUndoableDelete({
      remove: () => deletePlace(place.id),
      restore: restorePlace,
      deletedMessage: `Lugar "${place.nome}" excluído.`,
    });
    if (deleted) {
      setSelectedPlaceId(null);
    }
  };

  const visibleRouteLines = useMemo(() => {
    return routeLines
      .filter((r) => !tripFilter || r.tripId === tripFilter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [routeLines, tripFilter]);

  const draftRouteKm = useMemo(
    () => calculateRouteDistanceKm(draftRouteCoords),
    [draftRouteCoords],
  );

  const resetDrawingState = () => {
    setDrawingRoute(false);
    setDraftRouteCoords([]);
    setDraftRouteName('');
    setDraftRouteDate('');
  };

  const handleToggleDrawingRoute = () => {
    if (drawingRoute) {
      resetDrawingState();
      return;
    }
    setMovingPlaceId(null);
    setEmptyPointDraft(null);
    setSelectedPlaceId(null);
    setDraftRouteCoords([]);
    setDraftRouteName('');
    setDraftRouteTripId(tripFilter || '');
    setDrawingRoute(true);
  };

  const handleSaveDraftRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftRouteCoords.length < 2) {
      toast.error('Clique em ao menos 2 pontos no mapa para salvar a rota.');
      return;
    }
    if (!draftRouteName.trim()) {
      toast.error('Informe um nome para a rota.');
      return;
    }
    setSavingRoute(true);
    try {
      const saved = await saveRouteLine({
        nome: draftRouteName.trim(),
        cor: draftRouteColor,
        tripId: draftRouteTripId || undefined,
        data: draftRouteDate || undefined,
        coordinates: draftRouteCoords,
      });
      toast.success(`Rota "${saved.nome}" salva (${saved.distanciaKm} km).`);
      resetDrawingState();
      setShowRoutes(true);
      setSidebarTab('rotas');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar rota.');
    } finally {
      setSavingRoute(false);
    }
  };

  const handleFocusRoute = (route: RouteLine) => {
    const feature = parseRouteLineFeature(route);
    const coords = feature?.geometry.coordinates ?? [];
    if (coords.length === 0) return;
    const mid = coords[Math.floor(coords.length / 2)];
    if (!mid || mid[0] === undefined || mid[1] === undefined) return;
    setCameraTarget({
      nonce: nextNonce(),
      lon: mid[0],
      lat: mid[1],
      zoom: 12,
      pitch: 35,
    });
  };

  const handleDeleteRoute = async (route: RouteLine) => {
    await runUndoableDelete({
      remove: () => deleteRouteLine(route.id),
      restore: restoreRouteLine,
      deletedMessage: `Rota "${route.nome}" excluída.`,
    });
  };

  const handleExportRouteGeoJson = (route: RouteLine) => {
    const content = buildRouteLineGeoJson(route);
    const slug = slugify(route.nome, { lower: true, strict: true, locale: 'pt' });
    downloadTextFile(content, `${slug || 'rota'}.geojson`, 'application/geo+json;charset=utf-8');
    toast.success(`GeoJSON da rota "${route.nome}" exportado.`);
  };

  const flyToHome = () => {
    setCameraTarget({
      nonce: nextNonce(),
      lat: homeCoords.lat,
      lon: homeCoords.lon,
      zoom: 12.5,
      pitch: 45,
    });
  };

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-4rem)]">
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12 min-h-0">
        {/* Área do Mapa 3D */}
        <div className="relative lg:col-span-8 min-h-[480px]">
          <ExploreMapCanvas
            baseMode={baseMode}
            showMyCountries={showMyCountries}
            showPlaces={showPlaces}
            showOsmPois={showOsmPois}
            showRoutes={showRoutes}
            showTerrain={showTerrain}
            show3dBuildings={show3dBuildings}
            terrainExaggeration={terrainExaggeration}
            countries={countries}
            subdivisions={subdivisions}
            cities={cities}
            places={filteredPlaces}
            osmPois={visibleOsmPois}
            routeLines={visibleRouteLines}
            homeCoords={homeCoords}
            cameraTarget={cameraTarget}
            pitchCommand={pitchCommand}
            movingPlaceId={movingPlaceId}
            drawingRoute={drawingRoute}
            drawingColor={draftRouteColor}
            selectedPinCoords={selectedPinCoords}
            onMapClickEmpty={(payload) => void handleMapClickEmpty(payload)}
            onSelectPlace={(id) => {
              if (drawingRoute) return;
              setEmptyPointDraft(null);
              setSelectedPlaceId(id);
            }}
            onSelectOsmPoi={(poi) => {
              if (drawingRoute) return;
              handleSelectOsmPoi(poi);
            }}
            onViewportChange={setMapViewport}
            onProjectedPopupPointChange={setPopupScreenPos}
            onDraftRouteCoordsChange={setDraftRouteCoords}
          />

          <MapToolbar
            baseMode={baseMode}
            onBaseModeChange={setBaseMode}
            showMyCountries={showMyCountries}
            onToggleMyCountries={() => setShowMyCountries((v) => !v)}
            showPlaces={showPlaces}
            onTogglePlaces={() => setShowPlaces((v) => !v)}
            showOsmPois={showOsmPois}
            loadingOsmPois={loadingOsmPois}
            onToggleOsmPois={() => {
              const next = !showOsmPois;
              setShowOsmPois(next);
              if (!next) {
                setOsmPois([]);
                setLoadingOsmPois(false);
              } else if (mapViewport && mapViewport.zoom < OSM_POI_MIN_ZOOM) {
                toast.info(
                  'Aproxime o mapa (zoom cidade/região) para exibir os pontos turísticos do OpenStreetMap.',
                );
              }
            }}
            showTerrain={showTerrain}
            onToggleTerrain={() => setShowTerrain((v) => !v)}
            view3dEnabled={view3dEnabled}
            onToggleView3d={() => {
              const next = !view3dEnabled;
              setView3dEnabled(next);
              setPitchCommand({ nonce: nextNonce(), pitch: next ? 55 : 0 });
            }}
            legendOpen={legendOpen}
            onToggleLegend={() => setLegendOpen((v) => !v)}
            drawingRoute={drawingRoute}
            onToggleDrawingRoute={handleToggleDrawingRoute}
            homeName={homeCoords.nome}
            onFlyToHome={flyToHome}
            layerMenuOpen={layerMenuOpen}
            onToggleLayerMenu={() => setLayerMenuOpen((v) => !v)}
            onCloseLayerMenu={() => setLayerMenuOpen(false)}
            show3dBuildings={show3dBuildings}
            onChangeShow3dBuildings={setShow3dBuildings}
            showRoutes={showRoutes}
            onChangeShowRoutes={setShowRoutes}
            terrainExaggeration={terrainExaggeration}
            onChangeTerrainExaggeration={setTerrainExaggeration}
          />

          {movingPlaceId && (
            <div
              role="status"
              aria-live="polite"
              className="absolute top-14 left-3 z-20 flex items-center gap-2 rounded-full bg-[#122427] px-4 py-1.5 text-xs text-white shadow-lg"
            >
              <Move className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clique no mapa para definir a nova posição do pin.</span>
              <button
                type="button"
                onClick={() => setMovingPlaceId(null)}
                className="underline ml-1 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}

          {drawingRoute && (
            <form
              onSubmit={(e) => void handleSaveDraftRoute(e)}
              className="atlas-card absolute bottom-3 right-3 z-20 w-[300px] space-y-2.5 bg-[var(--bg-card-solid)]/96 p-3.5 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Spline className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                  Desenhar rota livre
                </span>
                <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                  {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(draftRouteKm)}{' '}
                  km · {draftRouteCoords.length} pts
                </span>
              </div>

              <p className="text-[11px] text-[var(--text-muted)]">
                Clique no mapa para adicionar pontos; dê duplo clique para finalizar o traçado.
              </p>

              <input
                type="text"
                value={draftRouteName}
                onChange={(e) => setDraftRouteName(e.target.value)}
                placeholder="Nome da rota (ex.: Trilha Centro Histórico)"
                aria-label="Nome da rota"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs"
              />

              <div className="flex items-center gap-1.5">
                {ROUTE_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Cor da rota ${hex}`}
                    aria-pressed={draftRouteColor === hex}
                    onClick={() => setDraftRouteColor(hex)}
                    className={cn(
                      'h-5 w-5 rounded-full border-2 cursor-pointer transition',
                      draftRouteColor === hex
                        ? 'scale-110 border-[var(--text-primary)]'
                        : 'border-white/80',
                    )}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <select
                  aria-label="Viagem da rota"
                  value={draftRouteTripId}
                  onChange={(e) => setDraftRouteTripId(e.target.value)}
                  className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-1 text-[11px]"
                >
                  <option value="">Sem viagem</option>
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label="Data da rota"
                  value={draftRouteDate}
                  onChange={(e) => setDraftRouteDate(e.target.value)}
                  className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-1 text-[11px]"
                />
              </div>

              <div className="flex justify-end gap-1.5 pt-1">
                <Button type="button" variant="ghost" size="sm" onClick={resetDrawingState}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingRoute || draftRouteCoords.length < 2 || !draftRouteName.trim()}
                >
                  Salvar rota
                </Button>
              </div>
            </form>
          )}

          {legendOpen && (
            <div className="atlas-card absolute bottom-3 left-3 z-20 max-h-64 w-64 overflow-y-auto bg-[var(--bg-card-solid)]/96 p-3 text-xs shadow-xl">
              <div className="mb-2 flex items-center justify-between">
                <SectionLabel>Legenda de pins</SectionLabel>
                <button
                  type="button"
                  onClick={() => setLegendOpen(false)}
                  aria-label="Fechar legenda"
                  className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              {categoryCounts.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Salve lugares para visualizar suas categorias aqui.
                </p>
              ) : (
                <ul className="space-y-1">
                  {categoryCounts.map((item) => {
                    const active = categoryFilter === item.category;
                    return (
                      <li key={item.category}>
                        <button
                          type="button"
                          onClick={() =>
                            setCategoryFilter((prev) =>
                              prev === item.category ? '' : item.category,
                            )
                          }
                          aria-pressed={active}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition cursor-pointer',
                            active
                              ? 'bg-[var(--primary)]/12 font-semibold text-[var(--primary)]'
                              : 'hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]',
                          )}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <PlacePinBadge categoria={item.category} size="xs" />
                            <span className="truncate text-[11px]">{item.label}</span>
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">{item.count}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          <MapPopup
            selectedPlace={selectedPlace}
            emptyPointDraft={emptyPointDraft}
            popupScreenPos={popupScreenPos}
            countryName={
              selectedPlace ? countryByIso2.get(selectedPlace.countryIso2)?.nome : undefined
            }
            cityName={
              selectedPlace?.cityId ? cityById.get(selectedPlace.cityId)?.nome : undefined
            }
            tripName={
              selectedPlace?.tripId ? tripById.get(selectedPlace.tripId)?.nome : undefined
            }
            linkedActivityDate={
              selectedPlace?.activityId
                ? activityById.get(selectedPlace.activityId)?.data
                : undefined
            }
            homeCoords={homeCoords}
            onCloseSelectedPlace={() => {
              setSelectedPlaceId(null);
              if (searchParams.has('placeId')) {
                const next = new URLSearchParams(searchParams);
                next.delete('placeId');
                setSearchParams(next, { replace: true });
              }
            }}
            onCloseEmptyDraft={() => setEmptyPointDraft(null)}
            onEditPlace={(place) => setPlaceModalState({ open: true, place })}
            onMovePlace={(placeId) => setMovingPlaceId(placeId)}
            onDeletePlace={(place) => void handleDeleteSelectedPlace(place)}
            onMarkPinFromDraft={(draft) =>
              setPlaceModalState({
                open: true,
                coords: { lat: draft.lat, lon: draft.lon },
                countryIso2: draft.countryIso2,
                cityName: draft.cityName,
                name: draft.title,
                category: draft.suggestedCategory,
                horarioGeral: draft.openingHours,
                link: draft.website,
                tripId: tripFilter || undefined,
              })
            }
            onMarkCityFromDraft={(draft) => void handleQuickSaveCity(draft)}
            onSetHomeFromDraft={(draft) => void handleSaveAsHome(draft)}
          />
        </div>

        {/* Painel direito "Explorar" */}
        <Card className="lg:col-span-4 flex flex-col gap-3 min-h-[420px] lg:max-h-full overflow-hidden">
          <div className="space-y-1">
            <Link
              to="/atlas"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Meu atlas
            </Link>
            <h1 className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
              Explorar
            </h1>
          </div>

          <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Buscar cidade, atração ou endereço</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar cidade, atração, endereço…"
                className="w-full rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] py-1.5 pr-3 pl-8 text-xs"
              />
            </label>
            <Button type="submit" size="sm" disabled={searching}>
              {searching ? '…' : 'Buscar'}
            </Button>
          </form>

          {searchResults.length > 0 && (
            <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
                <span>Resultados ({searchResults.length})</span>
                <button
                  type="button"
                  onClick={() => setSearchResults([])}
                  className="hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              </div>
              <ul className="divide-y divide-[var(--border-subtle)]">
                {searchResults.map((res) => (
                  <li key={res.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectSearchResult(res)}
                      className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="font-semibold text-[var(--text-primary)] truncate">
                            {res.nome}
                          </p>
                          {res.typeLabel && (
                            <Badge variant="neutral" className="shrink-0">
                              {res.typeLabel}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {res.subtitulo}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-[11px] text-[var(--text-muted)]">
            Busca: Nominatim + Photon/komoot, dados © OpenStreetMap. Clique em qualquer ponto do
            mapa para marcar um pin. Arraste com o botão direito do mouse para inclinar em 3D.
          </p>

          <div className="flex min-h-0 flex-1 flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Listas do mapa"
                className="inline-flex rounded-full bg-[var(--bg-subtle)] p-0.5 text-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'lugares'}
                  onClick={() => setSidebarTab('lugares')}
                  className={cn(
                    'rounded-full px-3 py-1 font-medium transition cursor-pointer',
                    sidebarTab === 'lugares'
                      ? 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Meus lugares ({filteredPlaces.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'rotas'}
                  onClick={() => setSidebarTab('rotas')}
                  className={cn(
                    'rounded-full px-3 py-1 font-medium transition cursor-pointer',
                    sidebarTab === 'rotas'
                      ? 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Rotas ({visibleRouteLines.length})
                </button>
              </div>
              {sidebarTab === 'lugares' && hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-[11px] font-medium text-[var(--primary)] hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>

            {sidebarTab === 'rotas' ? (
              <RoutesTab
                routes={visibleRouteLines}
                tripById={tripById}
                onFocusRoute={handleFocusRoute}
                onExportRoute={handleExportRouteGeoJson}
                onDeleteRoute={(route) => void handleDeleteRoute(route)}
              />
            ) : (
              <PlacesTab
                trips={trips}
                availableGroups={availableGroups}
                tripFilter={tripFilter}
                onTripFilterChange={setTripFilter}
                statusFilter={statusFilter}
                onStatusFilterChange={setStatusFilter}
                categoryFilter={categoryFilter}
                onCategoryFilterChange={setCategoryFilter}
                groupFilter={groupFilter}
                onGroupFilterChange={setGroupFilter}
                groupBy={groupBy}
                onGroupByChange={setGroupBy}
                filteredPlacesCount={filteredPlaces.length}
                groupedPlaceSections={groupedPlaceSections}
                cityById={cityById}
                countryByIso2={countryByIso2}
                tripById={tripById}
                homeCoords={homeCoords}
                selectedPlaceId={selectedPlaceId}
                onSelectPlace={(place) => {
                  setEmptyPointDraft(null);
                  setSelectedPlaceId(place.id);
                  setCameraTarget({
                    nonce: nextNonce(),
                    lat: place.lat,
                    lon: place.lon,
                    zoom: 14.5,
                    pitch: 46,
                  });
                }}
              />
            )}
          </div>
        </Card>
      </div>

      <PlaceFormModal
        open={placeModalState.open}
        place={placeModalState.place}
        initialCoords={placeModalState.coords}
        initialCountryIso2={placeModalState.countryIso2}
        initialCityName={placeModalState.cityName}
        initialName={placeModalState.name}
        initialCategory={placeModalState.category}
        initialHorarioGeral={placeModalState.horarioGeral}
        initialLink={placeModalState.link}
        initialTripId={placeModalState.tripId}
        existingGroups={availableGroups}
        countries={countries}
        cities={cities}
        trips={trips}
        destinations={destinations}
        activities={activities}
        onClose={() => setPlaceModalState({ open: false })}
        onSaved={(saved) => {
          setEmptyPointDraft(null);
          setSelectedPlaceId(saved.id);
        }}
      />
    </div>
  );
}
