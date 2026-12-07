import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import 'd3-transition';
import { zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import { Globe, Minus, Plus } from 'lucide-react';
import type { ContinentName } from '@/data/geoCatalog';
import {
  ALL_SUBDIVISION_FEATURES,
  MAP_HEIGHT,
  MAP_WIDTH,
  WORLD_COUNTRY_FEATURES,
  createAtlasProjection,
  getContinentViewportTransform,
  getCountryViewportTransform,
} from '@/data/geo/worldMapData';
import { COUNTRY_STATUS_META } from '@/db/atlasActions';
import { parseRouteLineFeature } from '@/db/routeLineActions';
import type { City, Country, CountryStatus, RouteLine, Subdivision } from '@/types/models';
import { cn } from '@/utils/cn';

export type AtlasStatusFilter =
  | 'todos'
  | 'visitados'
  | 'explorados'
  | 'desejos'
  | 'proximas_viagens';

export interface AtlasFocusCommand {
  nonce: number;
  type: 'continent' | 'country' | 'reset';
  continent?: ContinentName | 'todos';
  countryIso2?: string;
}

interface WorldAtlasMapProps {
  mode: 'mini' | 'interactive';
  countries: Country[];
  subdivisions: Subdivision[];
  cities: City[];
  routeLines?: RouteLine[];
  selectedCountryIso2?: string | null;
  selectedSubdivisionId?: string | null;
  statusFilter?: AtlasStatusFilter;
  upcomingCountryIso2s?: Set<string>;
  highlightCountryIso2s?: Set<string>;
  focusCommand?: AtlasFocusCommand | null;
  onSelectCountry?: (iso2: string) => void;
  onSelectSubdivision?: (subdivisionId: string) => void;
  onClickMapBackground?: () => void;
  className?: string;
}

interface HoverTooltip {
  x: number;
  y: number;
  title: string;
  subtitle: string;
}

interface CountryPathProps {
  d: string;
  iso2: string | null;
  label: string;
  status: CountryStatus;
  fill: string;
  fillOpacity: number;
  isSelected: boolean;
  strokeWidth: number;
  interactive: boolean;
  onHover: (clientX: number, clientY: number, title: string, subtitle: string) => void;
  onSelect?: (iso2: string) => void;
}

const CountryPath = memo(function CountryPath({
  d,
  iso2,
  label,
  status,
  fill,
  fillOpacity,
  isSelected,
  strokeWidth,
  interactive,
  onHover,
  onSelect,
}: CountryPathProps) {
  const canInteract = interactive && Boolean(iso2);
  return (
    <path
      d={d}
      fill={fill}
      fillOpacity={fillOpacity}
      stroke={isSelected ? 'var(--text-primary)' : 'rgba(255, 255, 255, 0.55)'}
      strokeWidth={strokeWidth}
      className={cn(
        canInteract &&
          'cursor-pointer transition-opacity hover:brightness-95 focus:outline-none',
      )}
      tabIndex={canInteract ? 0 : undefined}
      role={canInteract ? 'button' : undefined}
      aria-label={canInteract ? `${label}: ${COUNTRY_STATUS_META[status].label}` : undefined}
      onMouseMove={
        interactive
          ? (e) => onHover(e.clientX, e.clientY, label, COUNTRY_STATUS_META[status].label)
          : undefined
      }
      onClick={
        canInteract && iso2
          ? (e) => {
              e.stopPropagation();
              onSelect?.(iso2);
            }
          : undefined
      }
      onKeyDown={
        canInteract && iso2
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect?.(iso2);
              }
            }
          : undefined
      }
    />
  );
});

function getZoomBucket(k: number): number {
  if (k < 2.2) return 0;
  if (k < 4) return 1;
  if (k < 7) return 2;
  return 3;
}

export function WorldAtlasMap({
  mode,
  countries,
  subdivisions,
  cities,
  routeLines = [],
  selectedCountryIso2 = null,
  selectedSubdivisionId = null,
  statusFilter = 'todos',
  upcomingCountryIso2s,
  highlightCountryIso2s,
  focusCommand = null,
  onSelectCountry,
  onSelectSubdivision,
  onClickMapBackground,
  className,
}: WorldAtlasMapProps) {
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomGroupRef = useRef<SVGGElement | null>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const liveTransformRef = useRef({ k: 1, x: 0, y: 0 });
  const zoomBucketRef = useRef(0);
  const lastFocusNonceRef = useRef<number | null>(null);

  const [transform, setTransform] = useState({ k: 1, x: 0, y: 0 });
  const [tooltip, setTooltip] = useState<HoverTooltip | null>(null);

  const projection = useMemo(() => createAtlasProjection(), []);
  const pathGen = useMemo(() => geoPath(projection), [projection]);

  const spherePath = useMemo(() => pathGen({ type: 'Sphere' }) ?? '', [pathGen]);

  const countryByIso2 = useMemo(() => {
    const map = new Map<string, Country>();
    for (const c of countries) map.set(c.iso2, c);
    return map;
  }, [countries]);

  const subdivisionById = useMemo(() => {
    const map = new Map<string, Subdivision>();
    for (const s of subdivisions) map.set(s.id, s);
    return map;
  }, [subdivisions]);

  const renderedCountries = useMemo(
    () =>
      WORLD_COUNTRY_FEATURES.map((item) => ({
        ...item,
        d: pathGen(item.feature) ?? '',
      })),
    [pathGen],
  );

  const renderedSubdivisions = useMemo(
    () =>
      ALL_SUBDIVISION_FEATURES.map((item) => ({
        ...item,
        d: pathGen(item.feature) ?? '',
      })),
    [pathGen],
  );

  const renderedRoutes = useMemo(
    () =>
      routeLines
        .map((route) => {
          const feature = parseRouteLineFeature(route);
          const d = feature ? pathGen(feature) ?? '' : '';
          return d ? { route, d } : null;
        })
        .filter((item): item is { route: RouteLine; d: string } => item !== null),
    [routeLines, pathGen],
  );

  // Configurar d3-zoom no modo interativo com atualização direta de DOM durante o gesto
  useEffect(() => {
    if (mode !== 'interactive' || !svgRef.current) return;

    const svgSelection = select(svgRef.current);
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 14])
      .translateExtent([
        [-40, -40],
        [MAP_WIDTH + 40, MAP_HEIGHT + 40],
      ])
      .on('zoom', (event) => {
        const { k, x, y } = event.transform;
        liveTransformRef.current = { k, x, y };
        zoomGroupRef.current?.setAttribute('transform', `translate(${x}, ${y}) scale(${k})`);

        const nextBucket = getZoomBucket(k);
        if (nextBucket !== zoomBucketRef.current) {
          zoomBucketRef.current = nextBucket;
          setTransform({ k, x, y });
        }
      })
      .on('end', (event) => {
        const { k, x, y } = event.transform;
        liveTransformRef.current = { k, x, y };
        zoomBucketRef.current = getZoomBucket(k);
        setTransform({ k, x, y });
      });

    zoomBehaviorRef.current = behavior;
    svgSelection.call(behavior);

    return () => {
      svgSelection.interrupt();
      svgSelection.on('.zoom', null);
      zoomBehaviorRef.current = null;
    };
  }, [mode]);

  const applyZoomTransform = useCallback((next: { k: number; x: number; y: number }) => {
    if (!svgRef.current || !zoomBehaviorRef.current) {
      liveTransformRef.current = next;
      zoomBucketRef.current = getZoomBucket(next.k);
      setTransform(next);
      return;
    }
    const svgSelection = select(svgRef.current);
    const nextIdentity = zoomIdentity.translate(next.x, next.y).scale(next.k);
    try {
      svgSelection.transition().duration(320).call(zoomBehaviorRef.current.transform, nextIdentity);
    } catch {
      svgSelection.call(zoomBehaviorRef.current.transform, nextIdentity);
    }
  }, []);

  // Responder a comandos externos de foco apenas quando nonce mudar
  useEffect(() => {
    if (mode !== 'interactive' || !focusCommand) return;
    if (lastFocusNonceRef.current === focusCommand.nonce) return;
    lastFocusNonceRef.current = focusCommand.nonce;

    if (focusCommand.type === 'reset') {
      applyZoomTransform({ k: 1, x: 0, y: 0 });
      return;
    }
    if (focusCommand.type === 'continent' && focusCommand.continent) {
      applyZoomTransform(getContinentViewportTransform(focusCommand.continent));
      return;
    }
    if (focusCommand.type === 'country' && focusCommand.countryIso2) {
      const target = getCountryViewportTransform(focusCommand.countryIso2);
      if (target) applyZoomTransform(target);
    }
  }, [focusCommand, mode, applyZoomTransform]);

  const handleZoomStep = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const svgSelection = select(svgRef.current);
    try {
      svgSelection.transition().duration(220).call(zoomBehaviorRef.current.scaleBy, factor);
    } catch {
      svgSelection.call(zoomBehaviorRef.current.scaleBy, factor);
    }
  };

  const patternIdForStatus = useCallback((status: CountryStatus) => `${uid}-pat-${status}`, [uid]);

  const getFillForStatus = useCallback(
    (status: CountryStatus) => {
      if (status === 'visitado') return 'var(--map-visited-bg)';
      return `url(#${patternIdForStatus(status)})`;
    },
    [patternIdForStatus],
  );

  const isCountryHighlighted = useCallback(
    (iso2: string | null, status: CountryStatus): boolean => {
      if (statusFilter === 'todos') return true;
      if (statusFilter === 'visitados') return status === 'visitado' || status === 'explorado';
      if (statusFilter === 'explorados') return status === 'explorado';
      if (statusFilter === 'desejos') return status === 'desejo';
      if (statusFilter === 'proximas_viagens') {
        return Boolean(iso2 && upcomingCountryIso2s?.has(iso2));
      }
      return true;
    },
    [statusFilter, upcomingCountryIso2s],
  );

  const showBrazilSubdivisions =
    !highlightCountryIso2s &&
    (mode === 'mini' ||
      transform.k >= 2.2 ||
      selectedCountryIso2 === 'BR' ||
      Boolean(selectedSubdivisionId?.startsWith('BR-')));

  const showUkSubdivisions =
    !highlightCountryIso2s &&
    (mode === 'mini' ||
      transform.k >= 2.2 ||
      selectedCountryIso2 === 'GB' ||
      Boolean(selectedSubdivisionId?.startsWith('GB-')));

  const visibleSubdivisions = useMemo(
    () =>
      renderedSubdivisions.filter(
        (sub) =>
          (sub.countryIso2 === 'BR' && showBrazilSubdivisions) ||
          (sub.countryIso2 === 'GB' && showUkSubdivisions),
      ),
    [renderedSubdivisions, showBrazilSubdivisions, showUkSubdivisions],
  );

  // Projetar e agrupar pontos de cidades conforme o nível de zoom
  const visibleCityDots = useMemo(() => {
    const filtered = cities.filter((c) => {
      if (typeof c.lat !== 'number' || typeof c.lon !== 'number') return false;
      if (statusFilter === 'desejos') return c.status === 'desejo';
      return c.status === 'visitado' || c.status === 'explorado';
    });

    const projected: Array<{ city: City; px: number; py: number }> = [];
    const minDistPx = mode === 'mini' ? 10 : Math.max(2, 12 / transform.k);

    for (const city of filtered) {
      const coords = projection([city.lon!, city.lat!]);
      if (!coords) continue;
      const [px, py] = coords;
      const tooClose = projected.some(
        (existing) => Math.hypot(existing.px - px, existing.py - py) < minDistPx,
      );
      if (!tooClose) {
        projected.push({ city, px, py });
      }
    }
    return projected;
  }, [cities, projection, statusFilter, mode, transform.k]);

  const updateTooltipPosition = useCallback(
    (clientX: number, clientY: number, title: string, subtitle: string) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setTooltip({
        x: Math.min(Math.max(12, clientX - rect.left + 14), Math.max(12, rect.width - 210)),
        y: Math.min(Math.max(12, clientY - rect.top - 14), Math.max(12, rect.height - 64)),
        title,
        subtitle,
      });
    },
    [],
  );

  const patternScale = mode === 'interactive' ? 1 / Math.max(1, transform.k * 0.75) : 1;

  return (
    <div ref={containerRef} className={cn('relative select-none', className)}>
      <div
        className={cn(
          'relative overflow-hidden rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card-solid)]',
          mode === 'interactive' && 'cursor-grab active:cursor-grabbing',
        )}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          className={cn(
            'block w-full h-auto',
            mode === 'interactive' ? 'min-h-[340px] max-h-[560px]' : 'max-h-[245px]',
          )}
          role="group"
          aria-label="Mapa-múndi do Atlas Pessoal"
          onMouseLeave={() => setTooltip(null)}
        >
          <defs>
            {/* Não visitado: verde-água claro com hachura diagonal fina */}
            <pattern
              id={patternIdForStatus('nao_visitado')}
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
              patternTransform={`scale(${patternScale}) rotate(45)`}
            >
              <rect width={6} height={6} fill="var(--map-unvisited-bg)" />
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={6}
                stroke="var(--map-unvisited-hatch)"
                strokeWidth={1.3}
              />
            </pattern>

            {/* Na lista de desejos: listras diagonais vinho/rosa */}
            <pattern
              id={patternIdForStatus('desejo')}
              width={7}
              height={7}
              patternUnits="userSpaceOnUse"
              patternTransform={`scale(${patternScale}) rotate(45)`}
            >
              <rect width={7} height={7} fill="var(--map-wish-bg)" />
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={7}
                stroke="var(--map-wish-stripe)"
                strokeWidth={2.8}
              />
            </pattern>

            {/* Explorado profundamente: terracota escuro com pontilhado */}
            <pattern
              id={patternIdForStatus('explorado')}
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
              patternTransform={`scale(${patternScale})`}
            >
              <rect width={6} height={6} fill="var(--map-explored-bg)" />
              <circle cx={2.2} cy={2.2} r={1.05} fill="var(--map-explored-dot)" opacity={0.85} />
              <circle cx={5.2} cy={5.2} r={0.85} fill="var(--map-explored-dot)" opacity={0.65} />
            </pattern>
          </defs>

          <g ref={zoomGroupRef} transform={`translate(${transform.x}, ${transform.y}) scale(${transform.k})`}>
            {/* Fundo da esfera oceânica */}
            <path
              d={spherePath}
              fill="var(--bg-canvas-start)"
              stroke="var(--border-card)"
              strokeWidth={1 / transform.k}
              onClick={() => {
                if (mode === 'interactive') onClickMapBackground?.();
              }}
            />

            {/* Países */}
            <g>
              {renderedCountries.map((item) => {
                const record = item.iso2 ? countryByIso2.get(item.iso2) : undefined;
                const status: CountryStatus = record?.status ?? 'nao_visitado';
                const inTripHighlight = Boolean(
                  highlightCountryIso2s && item.iso2 && highlightCountryIso2s.has(item.iso2),
                );
                const highlighted = highlightCountryIso2s
                  ? inTripHighlight
                  : isCountryHighlighted(item.iso2, status);
                const isSelected = Boolean(
                  (item.iso2 && item.iso2 === selectedCountryIso2) || inTripHighlight,
                );
                const label = record?.nome ?? item.fallbackName;
                const pathFill = highlightCountryIso2s
                  ? inTripHighlight
                    ? 'var(--map-visited-bg)'
                    : 'var(--map-unvisited-bg)'
                  : getFillForStatus(status);
                const strokeWidth = isSelected
                  ? 1.5 / transform.k
                  : 0.55 / Math.max(1, transform.k * 0.8);

                return (
                  <CountryPath
                    key={item.key}
                    d={item.d}
                    iso2={item.iso2}
                    label={label}
                    status={status}
                    fill={pathFill}
                    fillOpacity={highlighted ? 1 : highlightCountryIso2s ? 0.32 : 0.24}
                    isSelected={isSelected}
                    strokeWidth={strokeWidth}
                    interactive={mode === 'interactive'}
                    onHover={updateTooltipPosition}
                    onSelect={onSelectCountry}
                  />
                );
              })}
            </g>

            {/* Subdivisões do Brasil (27) e Reino Unido (4) */}
            {visibleSubdivisions.length > 0 && (
              <g>
                {visibleSubdivisions.map((sub) => {
                  const record = subdivisionById.get(sub.id);
                  const parentCountry = countryByIso2.get(sub.countryIso2);
                  const status: CountryStatus = record?.status ?? parentCountry?.status ?? 'nao_visitado';
                  const highlighted = isCountryHighlighted(sub.countryIso2, status);
                  const isSelected = sub.id === selectedSubdivisionId;
                  const countryLabel = sub.countryIso2 === 'BR' ? 'Brasil' : 'Reino Unido';

                  return (
                    <path
                      key={sub.id}
                      d={sub.d}
                      fill={getFillForStatus(status)}
                      fillOpacity={highlighted ? 1 : 0.24}
                      stroke={
                        isSelected
                          ? 'var(--text-primary)'
                          : mode === 'interactive'
                            ? 'rgba(27, 45, 48, 0.35)'
                            : 'rgba(255, 255, 255, 0.35)'
                      }
                      strokeWidth={
                        isSelected
                          ? 1.5 / transform.k
                          : (mode === 'interactive' ? 0.65 : 0.35) / transform.k
                      }
                      className={cn(
                        mode === 'interactive' &&
                          'cursor-pointer hover:brightness-95 focus:outline-none',
                      )}
                      tabIndex={mode === 'interactive' ? 0 : undefined}
                      role={mode === 'interactive' ? 'button' : undefined}
                      aria-label={
                        mode === 'interactive'
                          ? `${sub.nome}, ${countryLabel}: ${COUNTRY_STATUS_META[status].label}`
                          : undefined
                      }
                      onMouseMove={(e) => {
                        if (mode !== 'interactive') return;
                        e.stopPropagation();
                        updateTooltipPosition(
                          e.clientX,
                          e.clientY,
                          sub.nome,
                          `${countryLabel} · ${COUNTRY_STATUS_META[status].label}`,
                        );
                      }}
                      onClick={(e) => {
                        if (mode !== 'interactive') return;
                        e.stopPropagation();
                        onSelectSubdivision?.(sub.id);
                      }}
                      onKeyDown={(e) => {
                        if (mode !== 'interactive') return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectSubdivision?.(sub.id);
                        }
                      }}
                    />
                  );
                })}
              </g>
            )}

            {/* Rotas desenhadas sincronizadas com o Explorar mapa */}
            {renderedRoutes.length > 0 && (
              <g className="atlas-route-lines">
                {renderedRoutes.map(({ route, d }) => (
                  <path
                    key={route.id}
                    data-route-id={route.id}
                    d={d}
                    fill="none"
                    stroke={route.cor}
                    strokeWidth={(mode === 'mini' ? 1.5 : 2.3) / Math.sqrt(transform.k)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={mode === 'interactive' ? 'pointer-events-auto cursor-pointer' : undefined}
                    onMouseMove={(e) => {
                      if (mode !== 'interactive') return;
                      e.stopPropagation();
                      updateTooltipPosition(
                        e.clientX,
                        e.clientY,
                        route.nome,
                        `Rota · ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(route.distanciaKm)} km`,
                      );
                    }}
                  />
                ))}
              </g>
            )}

            {/* Cidades marcadas no atlas */}
            {visibleCityDots.map(({ city, px, py }) => (
              <circle
                key={city.id}
                cx={px}
                cy={py}
                r={(mode === 'mini' ? 3 : 3.8) / Math.sqrt(transform.k)}
                fill="#123F46"
                stroke="#FCF8EC"
                strokeWidth={1.1 / Math.sqrt(transform.k)}
                className="pointer-events-auto"
                onMouseMove={(e) => {
                  if (mode !== 'interactive') return;
                  e.stopPropagation();
                  updateTooltipPosition(
                    e.clientX,
                    e.clientY,
                    city.nome,
                    `${city.tipo} · ${COUNTRY_STATUS_META[city.status].label}`,
                  );
                }}
              />
            ))}
          </g>
        </svg>

        {/* Controles flutuantes de zoom (+ / - / globo inteiro) */}
        {mode === 'interactive' && (
          <div
            data-export-ignore="true"
            className="no-print absolute top-3 right-3 flex flex-col overflow-hidden rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)]/95 shadow-sm"
          >
            <button
              type="button"
              onClick={() => handleZoomStep(1.6)}
              aria-label="Aproximar mapa"
              title="Aproximar"
              className="flex h-8 w-8 items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(0.625)}
              aria-label="Afastar mapa"
              title="Afastar"
              className="flex h-8 w-8 items-center justify-center border-y border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => applyZoomTransform({ k: 1, x: 0, y: 0 })}
              aria-label="Ver globo inteiro"
              title="Ver globo inteiro"
              className="flex h-8 w-8 items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Tooltip escuro petróleo */}
        {mode === 'interactive' && tooltip && (
          <div
            role="tooltip"
            style={{ left: tooltip.x, top: tooltip.y }}
            className="pointer-events-none absolute z-20 min-w-[140px] max-w-[220px] rounded-xl bg-[var(--map-tooltip-bg)] px-3 py-2 text-[var(--map-tooltip-fg)] shadow-lg"
          >
            <p className="font-serif text-sm font-semibold leading-snug">{tooltip.title}</p>
            <p className="mt-0.5 text-[11px] opacity-80">{tooltip.subtitle}</p>
          </div>
        )}
      </div>

      {/* Legenda na base do mapa interativo */}
      {mode === 'interactive' && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs text-[var(--text-secondary)]">
          {(
            [
              ['nao_visitado', 'Não visitado'],
              ['desejo', 'Na lista de desejos'],
              ['visitado', 'Visitado'],
              ['explorado', 'Explorado profundamente'],
            ] as const
          ).map(([status, label]) => (
            <span key={status} className="inline-flex items-center gap-2">
              <svg className="h-3.5 w-3.5 rounded-[4px] border border-[var(--border-card)]" viewBox="0 0 14 14" aria-hidden="true">
                <rect
                  width="14"
                  height="14"
                  fill={
                    status === 'visitado'
                      ? 'var(--map-visited-bg)'
                      : `url(#${patternIdForStatus(status)})`
                  }
                />
              </svg>
              <span>{label}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
