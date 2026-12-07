import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { toPng } from 'html-to-image';
import { ImageDown, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { CONTINENT_LIST } from '@/data/geo/worldMapData';
import { TOTAL_SOVEREIGN_COUNTRIES, type ContinentName } from '@/data/geoCatalog';
import { db } from '@/db/database';
import { AtlasSidePanel } from '@/components/atlas/AtlasSidePanel';
import { NewCityModal } from '@/components/atlas/NewCityModal';
import { VisaRuleModal } from '@/components/atlas/VisaRuleModal';
import {
  WorldAtlasMap,
  type AtlasFocusCommand,
  type AtlasStatusFilter,
} from '@/components/atlas/WorldAtlasMap';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import type { Country } from '@/types/models';
import { cn } from '@/utils/cn';

const ACTIVE_TRIP_STATUSES = new Set(['ideia', 'planejamento', 'reservada', 'andamento']);

const STATUS_FILTER_PILLS: Array<{ key: AtlasStatusFilter; label: string }> = [
  { key: 'todos', label: 'Todos' },
  { key: 'visitados', label: 'Visitados' },
  { key: 'explorados', label: 'Explorados' },
  { key: 'desejos', label: 'Desejos' },
  { key: 'proximas_viagens', label: 'Próximas viagens' },
];

export function AtlasPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const exportMapRef = useRef<HTMLDivElement | null>(null);

  const countries = useLiveQuery(() => db.countries.orderBy('nome').toArray(), [], []);
  const subdivisions = useLiveQuery(() => db.subdivisions.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const tripDestinations = useLiveQuery(() => db.tripDestinations.toArray(), [], []);
  const docs = useLiveQuery(() => db.travelDocs.toArray(), [], []);
  const wishes = useLiveQuery(() => db.wishes.toArray(), [], []);
  const routeLines = useLiveQuery(() => db.routeLines.toArray(), [], []);

  const [statusFilter, setStatusFilter] = useState<AtlasStatusFilter>('todos');
  const [continentFilter, setContinentFilter] = useState<ContinentName | 'todos'>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCountryIso2, setSelectedCountryIso2] = useState<string | null>(null);
  const [selectedSubdivisionId, setSelectedSubdivisionId] = useState<string | null>(null);
  const [focusCommand, setFocusCommand] = useState<AtlasFocusCommand | null>(null);
  const [exportingImage, setExportingImage] = useState(false);

  useEffect(() => {
    const pais = searchParams.get('pais')?.trim().toUpperCase();
    if (pais && pais.length === 2) {
      setSelectedSubdivisionId(null);
      setSelectedCountryIso2(pais);
      setFocusCommand({
        nonce: Date.now(),
        type: 'country',
        countryIso2: pais,
      });
    }
  }, [searchParams]);

  const [cityModalTarget, setCityModalTarget] = useState<{
    iso2: string;
    subdivisionId?: string;
  } | null>(null);
  const [visaModalCountry, setVisaModalCountry] = useState<Country | null>(null);

  // Países ligados a viagens futuras (destinos ou documentos da viagem)
  const upcomingCountryIso2s = useMemo(() => {
    const activeTripIds = new Set(
      trips.filter((t) => ACTIVE_TRIP_STATUSES.has(t.status)).map((t) => t.id),
    );
    const cityCountryMap = new Map<string, string>();
    for (const c of cities) cityCountryMap.set(c.id, c.countryIso2);

    const set = new Set<string>();
    for (const dest of tripDestinations) {
      if (activeTripIds.has(dest.tripId)) {
        const iso = cityCountryMap.get(dest.cityId);
        if (iso) set.add(iso);
      }
    }
    for (const doc of docs) {
      if (doc.tripId && activeTripIds.has(doc.tripId) && doc.paisEmissor) {
        set.add(doc.paisEmissor);
      }
    }
    return set;
  }, [trips, cities, tripDestinations, docs]);

  const stats = useMemo(() => {
    const sovereign = countries.filter((c) => !c.isTerritorio);
    const visited = sovereign.filter((c) => c.status === 'visitado' || c.status === 'explorado');
    const explored = sovereign.filter((c) => c.status === 'explorado');
    const wishCountries = countries.filter((c) => c.status === 'desejo');
    const continents = new Set(visited.map((c) => c.continente));

    const brVisited = subdivisions.filter(
      (s) => s.countryIso2 === 'BR' && (s.status === 'visitado' || s.status === 'explorado'),
    ).length;
    const ukVisited = subdivisions.filter(
      (s) => s.countryIso2 === 'GB' && (s.status === 'visitado' || s.status === 'explorado'),
    ).length;

    const worldPercent = new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format((visited.length / TOTAL_SOVEREIGN_COUNTRIES) * 100);

    return {
      visitedCount: visited.length,
      exploredCount: explored.length,
      wishCount: wishCountries.length,
      continentCount: continents.size,
      brVisited,
      ukVisited,
      worldPercent,
    };
  }, [countries, subdivisions]);

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return countries.filter((c) => {
      if (continentFilter !== 'todos' && c.continente !== continentFilter) return false;
      if (statusFilter === 'visitados' && c.status !== 'visitado' && c.status !== 'explorado') {
        return false;
      }
      if (statusFilter === 'explorados' && c.status !== 'explorado') return false;
      if (statusFilter === 'desejos' && c.status !== 'desejo') return false;
      if (statusFilter === 'proximas_viagens' && !upcomingCountryIso2s.has(c.iso2)) return false;
      if (q && !c.nome.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [countries, continentFilter, statusFilter, upcomingCountryIso2s, searchQuery]);

  const triggerContinentFocus = (continent: ContinentName | 'todos') => {
    setContinentFilter(continent);
    setFocusCommand({
      nonce: Date.now(),
      type: continent === 'todos' ? 'reset' : 'continent',
      continent,
    });
  };

  const triggerCountryFocus = (iso2: string) => {
    setSelectedSubdivisionId(null);
    setSelectedCountryIso2(iso2);
    setFocusCommand({
      nonce: Date.now(),
      type: 'country',
      countryIso2: iso2,
    });
  };

  const handleSelectCountryFromList = (iso2: string | null) => {
    setSelectedSubdivisionId(null);
    setSelectedCountryIso2(iso2);
    if (iso2) {
      setFocusCommand({
        nonce: Date.now(),
        type: 'country',
        countryIso2: iso2,
      });
    }
  };

  const handleSelectSubdivision = (subId: string | null) => {
    if (!subId) {
      setSelectedSubdivisionId(null);
      return;
    }
    const parentIso2 = subId.split('-')[0] ?? null;
    setSelectedCountryIso2(parentIso2);
    setSelectedSubdivisionId(subId);
  };

  const cityModalCountry = cityModalTarget
    ? countries.find((c) => c.iso2 === cityModalTarget.iso2)
    : null;
  const cityModalSubdivisions = cityModalTarget
    ? subdivisions.filter((s) => s.countryIso2 === cityModalTarget.iso2)
    : [];

  const handleExportMapPng = async () => {
    if (!exportMapRef.current) return;
    setExportingImage(true);
    try {
      const dataUrl = await toPng(exportMapRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#F5F1E3',
        filter: (node) => !(node instanceof HTMLElement && node.dataset.exportIgnore === 'true'),
      });
      const link = document.createElement('a');
      link.download = `atlas-pessoal-${new Date().toISOString().slice(0, 10)}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Imagem PNG do mapa exportada.');
    } catch {
      toast.error('Não foi possível gerar a imagem PNG neste navegador.');
    } finally {
      setExportingImage(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Atlas de raspadinha"
        title="Meu atlas"
        badges={
          <>
            <StatChip
              bold={String(stats.visitedCount)}
              label="países"
              active={statusFilter === 'visitados'}
              onClick={() =>
                setStatusFilter((prev) => (prev === 'visitados' ? 'todos' : 'visitados'))
              }
            />
            <StatChip
              bold={String(stats.exploredCount)}
              label="explorados"
              active={statusFilter === 'explorados'}
              onClick={() =>
                setStatusFilter((prev) => (prev === 'explorados' ? 'todos' : 'explorados'))
              }
            />
            <StatChip
              bold={String(stats.wishCount)}
              label="desejos"
              active={statusFilter === 'desejos'}
              onClick={() => setStatusFilter((prev) => (prev === 'desejos' ? 'todos' : 'desejos'))}
            />
            <StatChip bold={String(stats.continentCount)} label="continentes" />
            <StatChip
              bold={`${stats.brVisited}/27`}
              label="estados do Brasil"
              active={selectedCountryIso2 === 'BR'}
              onClick={() => triggerCountryFocus('BR')}
            />
            <StatChip
              bold={`${stats.ukVisited}/4`}
              label="nações do Reino Unido"
              active={selectedCountryIso2 === 'GB'}
              onClick={() => triggerCountryFocus('GB')}
            />
            <StatChip bold={`${stats.worldPercent}%`} label="do mundo" />
          </>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => void handleExportMapPng()}
              disabled={exportingImage}
            >
              <ImageDown className="h-4 w-4" aria-hidden="true" />
              {exportingImage ? 'Gerando PNG…' : 'Exportar imagem'}
            </Button>
            <Button
              onClick={() =>
                navigate(
                  selectedCountryIso2 ? `/explorar?pais=${selectedCountryIso2}` : '/explorar',
                )
              }
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              Mapa detalhado e pins
            </Button>
          </div>
        }
      />

      {/* Filtros de status e continentes */}
      <div className="mb-5 space-y-2.5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por status">
          {STATUS_FILTER_PILLS.map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer',
                statusFilter === pill.key
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]',
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Enquadrar continente">
          <button
            type="button"
            onClick={() => triggerContinentFocus('todos')}
            className={cn(
              'rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer',
              continentFilter === 'todos'
                ? 'bg-[var(--primary)] text-white shadow-xs'
                : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]',
            )}
          >
            Mundo todo
          </button>
          {CONTINENT_LIST.map((continent) => (
            <button
              key={continent}
              type="button"
              onClick={() => triggerContinentFocus(continent)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer',
                continentFilter === continent
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]',
              )}
            >
              {continent}
            </button>
          ))}
        </div>
      </div>

      {/* Mapa + Painel lateral */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div
          ref={exportMapRef}
          className="lg:col-span-8 rounded-2xl bg-[var(--bg-page)] p-1"
        >
          <WorldAtlasMap
            mode="interactive"
            countries={countries}
            subdivisions={subdivisions}
            cities={cities}
            routeLines={routeLines}
            selectedCountryIso2={selectedCountryIso2}
            selectedSubdivisionId={selectedSubdivisionId}
            statusFilter={statusFilter}
            upcomingCountryIso2s={upcomingCountryIso2s}
            focusCommand={focusCommand}
            onSelectCountry={(iso2) => {
              setSelectedSubdivisionId(null);
              setSelectedCountryIso2(iso2);
            }}
            onSelectSubdivision={handleSelectSubdivision}
            onClickMapBackground={() => {
              setSelectedSubdivisionId(null);
              setSelectedCountryIso2(null);
            }}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] text-[var(--text-muted)]">
            <span>
              <strong className="font-semibold text-[var(--text-primary)]">Atlas Pessoal</strong> ·{' '}
              {stats.visitedCount} países ({stats.worldPercent}% do mundo) ·{' '}
              {stats.continentCount} continentes
            </span>
            {routeLines.length > 0 && <span>{routeLines.length} rotas no mapa</span>}
          </div>
        </div>

        <div className="lg:col-span-4">
          <AtlasSidePanel
            countries={countries}
            filteredCountries={filteredCountries}
            subdivisions={subdivisions}
            cities={cities}
            trips={trips}
            tripDestinations={tripDestinations}
            wishes={wishes}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            selectedCountryIso2={selectedCountryIso2}
            selectedSubdivisionId={selectedSubdivisionId}
            onSelectCountry={handleSelectCountryFromList}
            onSelectSubdivision={handleSelectSubdivision}
            onOpenNewCityModal={(iso2, subdivisionId) =>
              setCityModalTarget({ iso2, subdivisionId })
            }
            onOpenVisaModal={(country) => setVisaModalCountry(country)}
          />
        </div>
      </div>

      {cityModalTarget && cityModalCountry && (
        <NewCityModal
          open={Boolean(cityModalTarget)}
          countryIso2={cityModalCountry.iso2}
          countryName={cityModalCountry.nome}
          subdivisions={cityModalSubdivisions}
          defaultSubdivisionId={cityModalTarget.subdivisionId}
          onClose={() => setCityModalTarget(null)}
        />
      )}

      {visaModalCountry && (
        <VisaRuleModal
          open={Boolean(visaModalCountry)}
          country={visaModalCountry}
          onClose={() => setVisaModalCountry(null)}
        />
      )}
    </div>
  );
}

function StatChip({
  bold,
  label,
  active = false,
  onClick,
}: {
  bold: string;
  label: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const baseClass = cn(
    'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition',
    active
      ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--text-primary)]'
      : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
    onClick && 'cursor-pointer hover:bg-[var(--bg-card-hover)]',
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        <strong className="font-semibold text-[var(--text-primary)]">{bold}</strong>
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span className={baseClass}>
      <strong className="font-semibold text-[var(--text-primary)]">{bold}</strong>
      <span>{label}</span>
    </span>
  );
}
