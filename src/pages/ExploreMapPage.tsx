import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronLeft,
  Clock,
  Download,
  ExternalLink,
  Home,
  Layers,
  MapPin,
  Move,
  Pencil,
  Route,
  Search,
  Settings as SettingsIcon,
  Spline,
  Tag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { calculateDistanceKm, formatDistanceFromHome } from '@/config/mapSources';
import { PLACE_CATEGORY_VALUES } from '@/config/pinCatalog';
import { getCountryCentroid } from '@/data/geo/worldMapData';
import { DEFAULT_HOME } from '@/data/geoCatalog';
import { createCity } from '@/db/atlasActions';
import { db } from '@/db/database';
import {
  PLACE_CATEGORY_LABELS,
  PLACE_PRIORITY_LABELS,
  PLACE_STATUS_LABELS,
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
  updateRouteLineMeta,
} from '@/db/routeLineActions';
import { downloadTextFile } from '@/services/exportService';
import {
  reverseGeocodePoint,
  searchPlacesOnline,
  type GeocodingResult,
} from '@/services/geocoding';
import {
  ExploreMapCanvas,
  type MapCameraTarget,
  type MapPitchCommand,
} from '@/components/map/ExploreMapCanvas';
import { PlaceFormModal } from '@/components/places/PlaceFormModal';
import { PlacePinBadge } from '@/components/places/PlacePinBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Place, PlaceCategory, PlaceStatus, RouteLine } from '@/types/models';
import { cn } from '@/utils/cn';
import { formatMoney, formatShortDate } from '@/utils/format';

type ActivePointDraft = {
  lat: number;
  lon: number;
  title?: string;
  countryIso2?: string;
  countryName?: string;
  cityName?: string;
};

export function ExploreMapPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const countries = useLiveQuery(() => db.countries.orderBy('nome').toArray(), [], []);
  const subdivisions = useLiveQuery(() => db.subdivisions.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);
  const places = useLiveQuery(() => db.places.toArray(), [], []);
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const destinations = useLiveQuery(() => db.tripDestinations.toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const routeLines = useLiveQuery(() => db.routeLines.toArray(), [], []);
  const settings = useLiveQuery(() => db.settings.get('singleton'));

  // Controles de camada do mapa 3D
  const [baseMode, setBaseMode] = useState<'mapa' | 'satelite'>('mapa');
  const [showMyCountries, setShowMyCountries] = useState(true);
  const [showPlaces, setShowPlaces] = useState(true);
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
  const [sidebarTab, setSidebarTab] = useState<'lugares' | 'rotas'>('lugares');
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [editingRouteName, setEditingRouteName] = useState('');
  const [editingRouteColor, setEditingRouteColor] = useState<string>(ROUTE_COLOR_SWATCHES[0]);

  // Busca online
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);

  // Filtros e organização de "Meus lugares"
  const [tripFilter, setTripFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<PlaceStatus | ''>('');
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | ''>('');
  const [groupFilter, setGroupFilter] = useState('');
  const [groupBy, setGroupBy] = useState<'flat' | 'categoria' | 'grupo' | 'cidade'>('flat');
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
    tripId?: string;
  }>({ open: false });

  const homeCoords = settings?.casa ?? DEFAULT_HOME;

  const countryByIso2 = useMemo(() => {
    const map = new Map<string, (typeof countries)[number]>();
    for (const c of countries) map.set(c.iso2, c);
    return map;
  }, [countries]);

  const cityById = useMemo(() => {
    const map = new Map<string, (typeof cities)[number]>();
    for (const c of cities) map.set(c.id, c);
    return map;
  }, [cities]);

  const tripById = useMemo(() => {
    const map = new Map<string, (typeof trips)[number]>();
    for (const t of trips) map.set(t.id, t);
    return map;
  }, [trips]);

  const activityById = useMemo(() => {
    const map = new Map<string, (typeof activities)[number]>();
    for (const a of activities) map.set(a.id, a);
    return map;
  }, [activities]);

  // Sincronizar query params iniciais (?placeId, ?lat&lon&label, ?pais, ?tripId)
  useEffect(() => {
    const placeIdParam = searchParams.get('placeId');
    const latParam = searchParams.get('lat');
    const lonParam = searchParams.get('lon');
    const labelParam = searchParams.get('label');
    const paisParam = searchParams.get('pais');
    const tripIdParam = searchParams.get('tripId');

    if (tripIdParam) {
      setTripFilter(tripIdParam);
    }

    if (placeIdParam && places.length > 0) {
      const target = places.find((p) => p.id === placeIdParam);
      if (target) {
        setEmptyPointDraft(null);
        setSelectedPlaceId(target.id);
        setCameraTarget({
          nonce: Date.now(),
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
          nonce: Date.now(),
          lat: parsedLat,
          lon: parsedLon,
          zoom: 15,
          pitch: 45,
        });
        return;
      }
    }

    if (tripIdParam && places.length > 0) {
      const firstTripPlace = places.find((p) => !p.isCasa && p.tripId === tripIdParam);
      if (firstTripPlace) {
        setCameraTarget({
          nonce: Date.now(),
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
          nonce: Date.now(),
          lat: centroid.lat,
          lon: centroid.lon,
          zoom: 4.5,
          pitch: 18,
        });
      }
    }
  }, [searchParams, places.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const myPlaces = useMemo(() => places.filter((p) => !p.isCasa), [places]);

  const availableGroups = useMemo(() => {
    const unique = new Set<string>();
    for (const p of myPlaces) {
      const clean = p.grupo?.trim();
      if (clean) unique.add(clean);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [myPlaces]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<PlaceCategory, number>();
    for (const p of myPlaces) {
      counts.set(p.categoria, (counts.get(p.categoria) ?? 0) + 1);
    }
    return PLACE_CATEGORY_VALUES.filter((cat) => (counts.get(cat) ?? 0) > 0).map((cat) => ({
      category: cat,
      label: PLACE_CATEGORY_LABELS[cat],
      count: counts.get(cat) ?? 0,
    }));
  }, [myPlaces]);

  const hasActiveFilters = Boolean(tripFilter || statusFilter || categoryFilter || groupFilter);

  const filteredPlaces = useMemo(() => {
    return myPlaces
      .filter((p) => {
        if (tripFilter && p.tripId !== tripFilter) return false;
        if (statusFilter && p.situacao !== statusFilter) return false;
        if (categoryFilter && p.categoria !== categoryFilter) return false;
        if (groupFilter === '__sem_grupo__' && p.grupo?.trim()) return false;
        if (groupFilter && groupFilter !== '__sem_grupo__' && (p.grupo ?? '').trim() !== groupFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [myPlaces, tripFilter, statusFilter, categoryFilter, groupFilter]);

  const groupedPlaceSections = useMemo(() => {
    if (groupBy === 'flat') {
      return [{ key: 'all', title: '', category: undefined as PlaceCategory | undefined, items: filteredPlaces }];
    }

    const sections = new Map<
      string,
      { key: string; title: string; category?: PlaceCategory; items: Place[] }
    >();

    for (const place of filteredPlaces) {
      let key: string;
      let title: string;
      let category: PlaceCategory | undefined;

      if (groupBy === 'categoria') {
        key = place.categoria;
        title = PLACE_CATEGORY_LABELS[place.categoria];
        category = place.categoria;
      } else if (groupBy === 'grupo') {
        const cleanGroup = place.grupo?.trim();
        key = cleanGroup ? `grp-${cleanGroup}` : '__sem_grupo__';
        title = cleanGroup || 'Sem coleção definida';
      } else {
        const city = place.cityId ? cityById.get(place.cityId) : undefined;
        const country = countryByIso2.get(place.countryIso2);
        key = place.cityId ? `city-${place.cityId}` : `country-${place.countryIso2}`;
        title = city
          ? `${city.nome}${country ? `, ${country.nome}` : ''}`
          : country?.nome ?? 'Sem cidade definida';
      }

      const current = sections.get(key) ?? { key, title, category, items: [] };
      current.items.push(place);
      sections.set(key, current);
    }

    return Array.from(sections.values()).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  }, [filteredPlaces, groupBy, cityById, countryByIso2]);

  const selectedPlace = useMemo(
    () => (selectedPlaceId ? places.find((p) => p.id === selectedPlaceId) ?? null : null),
    [places, selectedPlaceId],
  );

  const selectedPinCoords = useMemo(() => {
    if (selectedPlace) return { lat: selectedPlace.lat, lon: selectedPlace.lon };
    if (emptyPointDraft) return { lat: emptyPointDraft.lat, lon: emptyPointDraft.lon };
    return null;
  }, [selectedPlace, emptyPointDraft]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    const results = await searchPlacesOnline(searchQuery);
    setSearchResults(results);
    if (results.length === 0) {
      toast.info('Nenhum local encontrado (verifique se está conectado).');
    }
    setSearching(false);
  };

  const handleSelectSearchResult = (res: GeocodingResult) => {
    setSelectedPlaceId(null);
    setEmptyPointDraft({
      lat: res.lat,
      lon: res.lon,
      title: res.nome,
      countryIso2: res.countryIso2,
      countryName: res.subtitulo,
      cityName: res.city ?? res.nome,
    });
    setCameraTarget({
      nonce: Date.now(),
      lat: res.lat,
      lon: res.lon,
      zoom: 13.5,
      pitch: 42,
    });
  };

  const handleMapClickEmpty = async (coords: { lat: number; lon: number }) => {
    if (movingPlaceId) {
      await movePlaceCoordinates(movingPlaceId, coords.lat, coords.lon);
      toast.success('Pin movido para a nova posição.');
      setSelectedPlaceId(movingPlaceId);
      setMovingPlaceId(null);
      return;
    }

    setSelectedPlaceId(null);
    setEmptyPointDraft({ lat: coords.lat, lon: coords.lon });

    const rev = await reverseGeocodePoint(coords.lat, coords.lon);
    if (rev) {
      setEmptyPointDraft((prev) =>
        prev && prev.lat === coords.lat && prev.lon === coords.lon
          ? {
              ...prev,
              countryIso2: rev.countryIso2,
              countryName: rev.countryName,
              cityName: rev.city,
            }
          : prev,
      );
    }
  };

  const handleSaveAsHome = async (draft: ActivePointDraft) => {
    const label = draft.cityName || draft.title || draft.countryName || 'Minha casa';
    await setHomeLocation(draft.lat, draft.lon, label);
    setEmptyPointDraft(null);
    toast.success(`"${label}" definida como sua casa.`);
  };

  const handleQuickSaveCity = async (draft: ActivePointDraft) => {
    const cityName = draft.cityName || draft.title;
    if (!cityName || !draft.countryIso2) {
      toast.info('Use "Marcar pin" para informar país e nome da cidade manualmente.');
      return;
    }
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
  };

  const handleDeleteSelectedPlace = async (place: Place) => {
    const snapshot = await deletePlace(place.id);
    if (!snapshot) return;
    setSelectedPlaceId(null);

    toast(`Lugar "${place.nome}" excluído.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restorePlace(snapshot);
        },
      },
    });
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
  };

  const handleFocusRoute = (route: RouteLine) => {
    const feature = parseRouteLineFeature(route);
    const coords = feature?.geometry.coordinates ?? [];
    if (coords.length === 0) return;
    const mid = coords[Math.floor(coords.length / 2)];
    setCameraTarget({
      nonce: Date.now(),
      lon: mid[0],
      lat: mid[1],
      zoom: 12,
      pitch: 35,
    });
  };

  const handleDeleteRoute = async (route: RouteLine) => {
    const removed = await deleteRouteLine(route.id);
    if (!removed) return;
    toast(`Rota "${route.nome}" excluída.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreRouteLine(removed);
        },
      },
    });
  };

  const handleExportRouteGeoJson = (route: RouteLine) => {
    const content = buildRouteLineGeoJson(route);
    const slug = route.nome
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '');
    downloadTextFile(content, `${slug || 'rota'}.geojson`, 'application/geo+json;charset=utf-8');
    toast.success(`GeoJSON da rota "${route.nome}" exportado.`);
  };

  const flyToHome = () => {
    setCameraTarget({
      nonce: Date.now(),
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
            showRoutes={showRoutes}
            showTerrain={showTerrain}
            show3dBuildings={show3dBuildings}
            terrainExaggeration={terrainExaggeration}
            countries={countries}
            subdivisions={subdivisions}
            cities={cities}
            places={filteredPlaces}
            routeLines={visibleRouteLines}
            homeCoords={homeCoords}
            cameraTarget={cameraTarget}
            pitchCommand={pitchCommand}
            movingPlaceId={movingPlaceId}
            drawingRoute={drawingRoute}
            drawingColor={draftRouteColor}
            selectedPinCoords={selectedPinCoords}
            onMapClickEmpty={(coords) => void handleMapClickEmpty(coords)}
            onSelectPlace={(id) => {
              if (drawingRoute) return;
              setEmptyPointDraft(null);
              setSelectedPlaceId(id);
            }}
            onProjectedPopupPointChange={setPopupScreenPos}
            onDraftRouteCoordsChange={setDraftRouteCoords}
          />

          {/* Barra superior de pílulas petróleo */}
          <div className="pointer-events-none absolute top-3 left-3 right-14 z-10 flex flex-wrap items-center gap-1.5">
            <div className="pointer-events-auto inline-flex rounded-full bg-[#123B41]/92 p-0.5 text-xs text-white shadow-md backdrop-blur-xs">
              <button
                type="button"
                onClick={() => setBaseMode('mapa')}
                className={cn(
                  'rounded-full px-3 py-1.5 font-medium transition cursor-pointer',
                  baseMode === 'mapa' ? 'bg-white text-[#123B41]' : 'text-white/85 hover:text-white',
                )}
              >
                Mapa
              </button>
              <button
                type="button"
                onClick={() => setBaseMode('satelite')}
                className={cn(
                  'rounded-full px-3 py-1.5 font-medium transition cursor-pointer',
                  baseMode === 'satelite'
                    ? 'bg-white text-[#123B41]'
                    : 'text-white/85 hover:text-white',
                )}
              >
                Satélite
              </button>
            </div>

            <MapTogglePill
              active={showMyCountries}
              label="Meus países"
              onClick={() => setShowMyCountries((v) => !v)}
            />
            <MapTogglePill
              active={showPlaces}
              label="Atrações"
              onClick={() => setShowPlaces((v) => !v)}
            />
            <MapTogglePill
              active={showTerrain}
              label="Relevo"
              onClick={() => setShowTerrain((v) => !v)}
            />
            <MapTogglePill
              active={view3dEnabled}
              label="Vista 3D"
              onClick={() => {
                const next = !view3dEnabled;
                setView3dEnabled(next);
                setPitchCommand({ nonce: Date.now(), pitch: next ? 55 : 0 });
              }}
            />
            <MapTogglePill
              active={legendOpen}
              label="Legenda"
              onClick={() => setLegendOpen((v) => !v)}
            />
            <button
              type="button"
              onClick={handleToggleDrawingRoute}
              aria-pressed={drawingRoute}
              className={cn(
                'pointer-events-auto inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition cursor-pointer backdrop-blur-xs',
                drawingRoute
                  ? 'bg-[#C46D3B] text-white ring-1 ring-white/40'
                  : 'bg-[#122427]/85 text-white/85 hover:text-white',
              )}
            >
              <Spline className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{drawingRoute ? 'Desenhando rota' : 'Desenhar linha'}</span>
            </button>

            <button
              type="button"
              onClick={flyToHome}
              title={`Voar para minha casa (${homeCoords.nome})`}
              aria-label="Voar para minha casa"
              className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-[#123B41]/92 text-white shadow-md hover:bg-[#165A62] cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
            </button>

            <div className="relative pointer-events-auto">
              <button
                type="button"
                onClick={() => setLayerMenuOpen((v) => !v)}
                title="Configurações de camadas 3D"
                aria-label="Configurações de camadas 3D"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#123B41]/92 text-white shadow-md hover:bg-[#165A62] cursor-pointer"
              >
                <SettingsIcon className="h-3.5 w-3.5" />
              </button>

              {layerMenuOpen && (
                <div className="atlas-card absolute top-10 left-0 z-30 w-64 bg-[var(--bg-card-solid)] p-3.5 text-xs shadow-xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-[var(--primary)]" />
                      Camadas 3D
                    </span>
                    <button
                      type="button"
                      onClick={() => setLayerMenuOpen(false)}
                      className="text-[var(--text-muted)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <label className="flex items-center justify-between py-1.5 cursor-pointer">
                    <span>Prédios 3D (zoom alto)</span>
                    <input
                      type="checkbox"
                      checked={show3dBuildings}
                      onChange={(e) => setShow3dBuildings(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                  </label>

                  <label className="flex items-center justify-between py-1.5 cursor-pointer">
                    <span>Rotas desenhadas</span>
                    <input
                      type="checkbox"
                      checked={showRoutes}
                      onChange={(e) => setShowRoutes(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                  </label>

                  <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                    <SectionLabel className="mb-1">
                      Exagero do relevo ({terrainExaggeration.toFixed(1)}×)
                    </SectionLabel>
                    <input
                      type="range"
                      min={1}
                      max={2.5}
                      step={0.1}
                      value={terrainExaggeration}
                      onChange={(e) => setTerrainExaggeration(Number(e.target.value))}
                      className="w-full accent-[var(--primary)]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Aviso de modo mover pin */}
          {movingPlaceId && (
            <div className="absolute top-14 left-3 z-20 flex items-center gap-2 rounded-full bg-[#122427] px-4 py-1.5 text-xs text-white shadow-lg">
              <Move className="h-3.5 w-3.5" />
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

          {/* Painel flutuante de desenho de rota (TerraDraw) */}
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
                <Button variant="ghost" size="sm" onClick={resetDrawingState}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={draftRouteCoords.length < 2 || !draftRouteName.trim()}
                >
                  Salvar rota
                </Button>
              </div>
            </form>
          )}

          {/* Legenda interativa de categorias de pins */}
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
                  <X className="h-3.5 w-3.5" />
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

          {/* Popover flutuante de Ponto vazio ou Pin salvo */}
          {(emptyPointDraft || selectedPlace) && (
            <div
              style={
                popupScreenPos
                  ? {
                      left: Math.min(Math.max(16, popupScreenPos.x - 140), 420),
                      top: Math.max(58, popupScreenPos.y - 210),
                    }
                  : { left: 16, bottom: 16 }
              }
              className="atlas-card absolute z-20 w-[290px] bg-[var(--bg-card-solid)]/96 p-4 shadow-2xl"
            >
              {selectedPlace ? (
                <SavedPlacePopup
                  place={selectedPlace}
                  countryName={countryByIso2.get(selectedPlace.countryIso2)?.nome}
                  cityName={
                    selectedPlace.cityId ? cityById.get(selectedPlace.cityId)?.nome : undefined
                  }
                  tripName={selectedPlace.tripId ? tripById.get(selectedPlace.tripId)?.nome : undefined}
                  linkedActivityDate={
                    selectedPlace.activityId
                      ? activityById.get(selectedPlace.activityId)?.data
                      : undefined
                  }
                  homeCoords={homeCoords}
                  onClose={() => {
                    setSelectedPlaceId(null);
                    if (searchParams.has('placeId')) {
                      const next = new URLSearchParams(searchParams);
                      next.delete('placeId');
                      setSearchParams(next, { replace: true });
                    }
                  }}
                  onEdit={() =>
                    setPlaceModalState({
                      open: true,
                      place: selectedPlace,
                    })
                  }
                  onMove={() => setMovingPlaceId(selectedPlace.id)}
                  onDelete={() => void handleDeleteSelectedPlace(selectedPlace)}
                />
              ) : (
                emptyPointDraft && (
                  <EmptyPointPopup
                    draft={emptyPointDraft}
                    onClose={() => setEmptyPointDraft(null)}
                    onMarkPin={() =>
                      setPlaceModalState({
                        open: true,
                        coords: { lat: emptyPointDraft.lat, lon: emptyPointDraft.lon },
                        countryIso2: emptyPointDraft.countryIso2,
                        cityName: emptyPointDraft.cityName,
                        name: emptyPointDraft.title,
                        tripId: tripFilter || undefined,
                      })
                    }
                    onMarkCity={() => void handleQuickSaveCity(emptyPointDraft)}
                    onSetHome={() => void handleSaveAsHome(emptyPointDraft)}
                  />
                )
              )}
            </div>
          )}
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
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-primary)] truncate">
                          {res.nome}
                        </p>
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

          {/* Meus lugares (n) / Rotas (m) */}
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-[var(--bg-subtle)] p-0.5 text-xs">
                <button
                  type="button"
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
                  onClick={() => {
                    setTripFilter('');
                    setStatusFilter('');
                    setCategoryFilter('');
                    setGroupFilter('');
                  }}
                  className="text-[11px] font-medium text-[var(--primary)] hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>

            {sidebarTab === 'rotas' ? (
              <div className="flex-1 overflow-y-auto pr-1 space-y-2">
                {visibleRouteLines.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    Nenhuma rota desenhada ainda. Clique em &quot;Desenhar linha&quot; no mapa para
                    traçar um percurso.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {visibleRouteLines.map((route) => {
                      const isEditing = editingRouteId === route.id;
                      const linkedTripName = route.tripId
                        ? tripById.get(route.tripId)?.nome
                        : undefined;
                      return (
                        <li key={route.id} className="py-2.5 text-xs space-y-1.5">
                          {isEditing ? (
                            <div className="space-y-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-2.5">
                              <input
                                type="text"
                                value={editingRouteName}
                                onChange={(e) => setEditingRouteName(e.target.value)}
                                aria-label="Editar nome da rota"
                                className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-xs"
                              />
                              <div className="flex items-center gap-1.5">
                                {ROUTE_COLOR_SWATCHES.map((hex) => (
                                  <button
                                    key={hex}
                                    type="button"
                                    onClick={() => setEditingRouteColor(hex)}
                                    className={cn(
                                      'h-4 w-4 rounded-full border cursor-pointer',
                                      editingRouteColor === hex
                                        ? 'ring-2 ring-[var(--primary)]'
                                        : 'border-white',
                                    )}
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setEditingRouteId(null)}
                                >
                                  Cancelar
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    await updateRouteLineMeta(route.id, {
                                      nome: editingRouteName,
                                      cor: editingRouteColor,
                                    });
                                    setEditingRouteId(null);
                                    toast.success('Rota atualizada.');
                                  }}
                                >
                                  Salvar
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleFocusRoute(route)}
                                  className="flex items-start gap-2 text-left min-w-0 cursor-pointer hover:opacity-80"
                                >
                                  <span
                                    className="mt-1 h-3 w-3 shrink-0 rounded-full border border-white shadow-xs"
                                    style={{ backgroundColor: route.cor }}
                                  />
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[var(--text-primary)] truncate">
                                      {route.nome}
                                    </p>
                                    <p className="text-[11px] text-[var(--text-secondary)]">
                                      {new Intl.NumberFormat('pt-BR', {
                                        maximumFractionDigits: 2,
                                      }).format(route.distanciaKm)}{' '}
                                      km
                                      {linkedTripName ? ` · ${linkedTripName}` : ''}
                                      {route.data ? ` · ${formatShortDate(route.data)}` : ''}
                                    </p>
                                  </div>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleExportRouteGeoJson(route)}
                                    title="Exportar GeoJSON"
                                    aria-label={`Exportar GeoJSON de ${route.nome}`}
                                    className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRouteId(route.id);
                                      setEditingRouteName(route.nome);
                                      setEditingRouteColor(route.cor);
                                    }}
                                    title="Editar rota"
                                    aria-label={`Editar rota ${route.nome}`}
                                    className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteRoute(route)}
                                    title="Excluir rota"
                                    aria-label={`Excluir rota ${route.nome}`}
                                    className="rounded p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : (
              <>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <select
                aria-label="Filtrar por viagem"
                value={tripFilter}
                onChange={(e) => setTripFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-[11px]"
              >
                <option value="">Todas as viagens</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por situação"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PlaceStatus | '')}
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-[11px]"
              >
                <option value="">Todas as situações</option>
                {(Object.entries(PLACE_STATUS_LABELS) as [PlaceStatus, string][]).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por categoria"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as PlaceCategory | '')}
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-[11px]"
              >
                <option value="">Todas as categorias</option>
                {(Object.entries(PLACE_CATEGORY_LABELS) as [PlaceCategory, string][]).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ),
                )}
              </select>

              <select
                aria-label="Filtrar por coleção"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-[11px]"
              >
                <option value="">Todas as coleções</option>
                <option value="__sem_grupo__">Sem coleção</option>
                {availableGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="font-medium">Organizar:</span>
              <select
                aria-label="Organizar lugares"
                value={groupBy}
                onChange={(e) =>
                  setGroupBy(e.target.value as 'flat' | 'categoria' | 'grupo' | 'cidade')
                }
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
              >
                <option value="flat">Lista A–Z</option>
                <option value="categoria">Por categoria</option>
                <option value="grupo">Por coleção</option>
                <option value="cidade">Por cidade</option>
              </select>
            </label>

            <div className="flex-1 overflow-y-auto pr-1">
              {filteredPlaces.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Nenhum lugar salvo corresponde aos filtros.
                </p>
              ) : (
                <div className="space-y-3">
                  {groupedPlaceSections.map((section) => (
                    <div key={section.key}>
                      {groupBy !== 'flat' && (
                        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-[var(--bg-card-solid)]/95 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] backdrop-blur-xs">
                          <span className="flex items-center gap-1.5 truncate">
                            {section.category && (
                              <PlacePinBadge categoria={section.category} size="xs" />
                            )}
                            <span className="truncate">{section.title}</span>
                          </span>
                          <span>{section.items.length}</span>
                        </div>
                      )}

                      <ul className="divide-y divide-[var(--border-subtle)]">
                        {section.items.map((place) => {
                          const cityName = place.cityId ? cityById.get(place.cityId)?.nome : undefined;
                          const countryName = countryByIso2.get(place.countryIso2)?.nome;
                          const tripName = place.tripId ? tripById.get(place.tripId)?.nome : undefined;
                          const km = calculateDistanceKm(homeCoords, {
                            lat: place.lat,
                            lon: place.lon,
                          });

                          return (
                            <li key={place.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setEmptyPointDraft(null);
                                  setSelectedPlaceId(place.id);
                                  setCameraTarget({
                                    nonce: Date.now(),
                                    lat: place.lat,
                                    lon: place.lon,
                                    zoom: 14.5,
                                    pitch: 46,
                                  });
                                }}
                                className={cn(
                                  'flex w-full items-start gap-2.5 px-2 py-2.5 text-left transition hover:bg-[var(--bg-subtle)] cursor-pointer',
                                  selectedPlaceId === place.id && 'bg-[var(--bg-subtle)] rounded-xl',
                                )}
                              >
                                <PlacePinBadge place={place} size="sm" className="mt-0.5" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                      {place.nome}
                                    </p>
                                    {place.grupo && (
                                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                        {place.grupo}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                                    {PLACE_CATEGORY_LABELS[place.categoria]}
                                    {cityName || countryName
                                      ? ` · ${[cityName, countryName].filter(Boolean).join(', ')}`
                                      : ''}
                                  </p>
                                  <p className="text-[11px] font-medium text-[var(--text-primary)]">
                                    {formatDistanceFromHome(km)}
                                  </p>
                                  <p className="text-[10px] text-[var(--text-muted)] truncate">
                                    {PLACE_STATUS_LABELS[place.situacao]} ·{' '}
                                    {PLACE_PRIORITY_LABELS[place.prioridade]}
                                    {tripName ? ` · ${tripName}` : ''}
                                  </p>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
              </>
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

function MapTogglePill({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'pointer-events-auto rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition cursor-pointer backdrop-blur-xs',
        active
          ? 'bg-[#165A62] text-white ring-1 ring-white/30'
          : 'bg-[#122427]/85 text-white/70 hover:text-white',
      )}
    >
      {label}
    </button>
  );
}

function EmptyPointPopup({
  draft,
  onClose,
  onMarkPin,
  onMarkCity,
  onSetHome,
}: {
  draft: ActivePointDraft;
  onClose: () => void;
  onMarkPin: () => void;
  onMarkCity: () => void;
  onSetHome: () => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <SectionLabel>{draft.title ? 'Local encontrado' : 'Ponto no mapa'}</SectionLabel>
          <h3 className="mt-0.5 font-serif text-base font-semibold text-[var(--text-primary)]">
            {draft.title || draft.cityName || draft.countryName || 'Coordenada selecionada'}
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            {draft.countryName ? `${draft.countryName} · ` : ''}
            {draft.lat.toFixed(5)}, {draft.lon.toFixed(5)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" onClick={onMarkPin}>
          <MapPin className="h-3.5 w-3.5" />
          Marcar pin
        </Button>
        <Button variant="secondary" size="sm" onClick={onMarkCity}>
          Marcar cidade aqui
        </Button>
        <Button variant="secondary" size="sm" onClick={onSetHome}>
          <Home className="h-3.5 w-3.5" />
          É minha casa
        </Button>
      </div>
    </div>
  );
}

function SavedPlacePopup({
  place,
  countryName,
  cityName,
  tripName,
  linkedActivityDate,
  homeCoords,
  onClose,
  onEdit,
  onMove,
  onDelete,
}: {
  place: Place;
  countryName?: string;
  cityName?: string;
  tripName?: string;
  linkedActivityDate?: string;
  homeCoords: { lat: number; lon: number };
  onClose: () => void;
  onEdit: () => void;
  onMove: () => void;
  onDelete: () => void;
}) {
  const km = calculateDistanceKm(homeCoords, { lat: place.lat, lon: place.lon });

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <PlacePinBadge place={place} size="sm" className="mt-0.5" />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--chip-planning-fg)]">
              {PLACE_STATUS_LABELS[place.situacao]} · {PLACE_PRIORITY_LABELS[place.prioridade]}
            </p>
            <h3 className="mt-0.5 font-serif text-lg font-semibold text-[var(--text-primary)] leading-tight">
              {place.nome}
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {PLACE_CATEGORY_LABELS[place.categoria]}
              {cityName || countryName
                ? ` · ${[cityName, countryName].filter(Boolean).join(', ')}`
                : ''}{' '}
              · {formatDistanceFromHome(km)}
            </p>
            {place.grupo && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                {place.grupo}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar popup"
          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {(place.horario?.geral || place.custo) && (
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-primary)]">
          {place.horario?.geral && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-[var(--text-muted)]" />
              {place.horario.geral}
            </span>
          )}
          {place.custo && (
            <span className="inline-flex items-center gap-1 font-medium">
              <Ticket className="h-3 w-3 text-[var(--text-muted)]" />
              {formatMoney(place.custo.valor, place.custo.moeda)}
            </span>
          )}
        </div>
      )}

      {tripName && place.tripId && (
        <div className="space-y-1">
          <Link
            to={`/viagens/${place.tripId}/resumo`}
            className="block font-medium text-[var(--primary)] hover:underline"
          >
            {tripName}
          </Link>
          {place.activityId && (
            <Link
              to={`/viagens/${place.tripId}/roteiro`}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--primary)] hover:underline"
            >
              <Route className="h-3 w-3" />
              No roteiro: {linkedActivityDate ? formatShortDate(linkedActivityDate) : 'Sem data'}
            </Link>
          )}
        </div>
      )}

      {place.links.length > 0 && (
        <a
          href={place.links[0]}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 truncate max-w-full text-[11px] text-[var(--primary)] hover:underline"
        >
          <ExternalLink className="h-3 w-3 shrink-0" />
          <span className="truncate">{place.links[0]}</span>
        </a>
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Pencil className="h-3 w-3" />
          Editar
        </Button>
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Route className="h-3 w-3" />
          Pôr no roteiro
        </Button>
        <button
          type="button"
          onClick={onMove}
          className="px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          Mover
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label="Excluir lugar"
          title="Excluir lugar"
          className="ml-auto rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
