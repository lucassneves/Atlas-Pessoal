import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Check,
  ChevronLeft,
  Compass,
  FileQuestion,
  Globe,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  COUNTRY_STATUS_META,
  COUNTRY_STATUS_ORDER,
  addCountryWish,
  deleteCity,
  restoreCity,
  updateCityStatus,
  updateCountryStatus,
  updateSubdivisionStatus,
} from '@/db/atlasActions';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type {
  City,
  Country,
  CountryStatus,
  Subdivision,
  Trip,
  TripDestination,
  Wish,
} from '@/types/models';
import { cn } from '@/utils/cn';
import { formatPeriodRange, formatShortDate } from '@/utils/format';

interface AtlasSidePanelProps {
  countries: Country[];
  filteredCountries: Country[];
  subdivisions: Subdivision[];
  cities: City[];
  trips: Trip[];
  tripDestinations: TripDestination[];
  wishes: Wish[];
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  selectedCountryIso2: string | null;
  selectedSubdivisionId: string | null;
  onSelectCountry: (iso2: string | null) => void;
  onSelectSubdivision: (subdivisionId: string | null) => void;
  onOpenNewCityModal: (countryIso2: string, subdivisionId?: string) => void;
  onOpenVisaModal: (country: Country) => void;
}

const STATUS_ICONS: Record<CountryStatus, typeof Globe> = {
  nao_visitado: Globe,
  desejo: Star,
  visitado: Check,
  explorado: Award,
};

const STATUS_DOT_STYLE: Record<CountryStatus, string> = {
  nao_visitado: 'bg-[var(--map-unvisited-bg)] border-[var(--map-unvisited-hatch)]',
  desejo: 'bg-[var(--map-wish-bg)] border-[var(--map-wish-stripe)]',
  visitado: 'bg-[var(--map-visited-bg)] border-[var(--map-visited-bg)]',
  explorado: 'bg-[var(--map-explored-bg)] border-[var(--map-explored-dot)]',
};

function StatusSegmentedControl({
  currentStatus,
  onChange,
}: {
  currentStatus: CountryStatus;
  onChange: (next: CountryStatus) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Selecionar status"
      className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-1"
    >
      {COUNTRY_STATUS_ORDER.map((status) => {
        const Icon = STATUS_ICONS[status];
        const active = currentStatus === status;
        return (
          <button
            key={status}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(status)}
            className={cn(
              'flex flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-medium transition cursor-pointer',
              active
                ? 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-card)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="truncate max-w-full">{COUNTRY_STATUS_META[status].shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

function CityListItem({
  city,
  onStatusChange,
  onDelete,
}: {
  city: City;
  onStatusChange: (city: City, next: CountryStatus) => void;
  onDelete: (city: City) => void;
}) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs">
      <span className="min-w-0 font-medium text-[var(--text-primary)] truncate">{city.nome}</span>
      <div className="flex items-center gap-1.5 shrink-0">
        <select
          aria-label={`Status de ${city.nome}`}
          value={city.status}
          onChange={(e) => onStatusChange(city, e.target.value as CountryStatus)}
          className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-[11px] text-[var(--text-primary)] cursor-pointer"
        >
          {COUNTRY_STATUS_ORDER.map((status) => (
            <option key={status} value={status}>
              {COUNTRY_STATUS_META[status].shortLabel}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onDelete(city)}
          aria-label={`Excluir cidade ${city.nome}`}
          title="Excluir cidade"
          className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-red-500/10 hover:text-red-600 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

export function AtlasSidePanel({
  countries,
  filteredCountries,
  subdivisions,
  cities,
  trips,
  tripDestinations,
  wishes,
  searchQuery,
  onSearchQueryChange,
  selectedCountryIso2,
  selectedSubdivisionId,
  onSelectCountry,
  onSelectSubdivision,
  onOpenNewCityModal,
  onOpenVisaModal,
}: AtlasSidePanelProps) {
  const [wishDraftOpen, setWishDraftOpen] = useState(false);
  const [wishTitle, setWishTitle] = useState('');

  const selectedCountry = useMemo(
    () => (selectedCountryIso2 ? countries.find((c) => c.iso2 === selectedCountryIso2) ?? null : null),
    [countries, selectedCountryIso2],
  );

  const selectedSubdivision = useMemo(
    () =>
      selectedSubdivisionId
        ? subdivisions.find((s) => s.id === selectedSubdivisionId) ?? null
        : null,
    [subdivisions, selectedSubdivisionId],
  );

  const countryForSubdivision = useMemo(
    () =>
      selectedSubdivision
        ? countries.find((c) => c.iso2 === selectedSubdivision.countryIso2) ?? null
        : null,
    [countries, selectedSubdivision],
  );

  const handleCountryStatusChange = async (country: Country, next: CountryStatus) => {
    if (country.status === next) return;
    const res = await updateCountryStatus(country.iso2, next);
    if (!res) return;

    toast(`${res.countryName}: ${COUNTRY_STATUS_META[next].toastSuffix}.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void updateCountryStatus(country.iso2, res.previousStatus);
        },
      },
    });
  };

  const handleSubdivisionStatusChange = async (sub: Subdivision, next: CountryStatus) => {
    if (sub.status === next) return;
    const res = await updateSubdivisionStatus(sub.id, next);
    if (!res) return;

    toast(`${res.subdivisionName}: ${COUNTRY_STATUS_META[next].toastSuffix}.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void updateSubdivisionStatus(sub.id, res.previousStatus);
        },
      },
    });
  };

  const handleCityStatusChange = async (city: City, next: CountryStatus) => {
    if (city.status === next) return;
    const res = await updateCityStatus(city.id, next);
    if (!res) return;

    toast(`${res.cityName}: ${COUNTRY_STATUS_META[next].toastSuffix}.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void updateCityStatus(city.id, res.previousStatus);
        },
      },
    });
  };

  const handleDeleteCity = async (city: City) => {
    const snapshot = await deleteCity(city.id);
    if (!snapshot) return;

    const message =
      snapshot.deletedDestinations.length > 0
        ? `Cidade "${snapshot.city.nome}" excluída (removida de ${snapshot.deletedDestinations.length} destino(s) de viagem).`
        : `Cidade "${snapshot.city.nome}" excluída.`;

    toast(message, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreCity(snapshot).then(() => {
            toast.success(`Cidade "${snapshot.city.nome}" restaurada.`);
          });
        },
      },
    });
  };

  // Visão: Detalhe da subdivisão (estado BR ou nação UK)
  if (selectedSubdivision && countryForSubdivision) {
    const subCities = cities.filter((c) => c.subdivisionId === selectedSubdivision.id);

    return (
      <Card className="flex flex-col gap-4 max-h-[620px] overflow-y-auto">
        <div>
          <button
            type="button"
            onClick={() => {
              onSelectSubdivision(null);
              onSelectCountry(countryForSubdivision.iso2);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {countryForSubdivision.nome}
          </button>

          <SectionLabel className="mt-3">
            {selectedSubdivision.tipo === 'estado' ? 'Estado do Brasil' : 'Nação do Reino Unido'}
          </SectionLabel>
          <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {selectedSubdivision.nome}
          </h2>
        </div>

        <StatusSegmentedControl
          currentStatus={selectedSubdivision.status}
          onChange={(next) => void handleSubdivisionStatusChange(selectedSubdivision, next)}
        />

        <p className="text-xs text-[var(--text-muted)]">
          Este status alimenta o contador de{' '}
          {selectedSubdivision.countryIso2 === 'BR'
            ? 'estados do Brasil (x/27)'
            : 'nações do Reino Unido (x/4)'}
          .
        </p>

        <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <SectionLabel>Cidades nesta região</SectionLabel>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onOpenNewCityModal(selectedSubdivision.countryIso2, selectedSubdivision.id)
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Cidade
            </Button>
          </div>

          {subCities.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Nenhuma cidade cadastrada ainda.</p>
          ) : (
            <ul className="space-y-1.5">
              {subCities.map((city) => (
                <CityListItem
                  key={city.id}
                  city={city}
                  onStatusChange={(c, next) => void handleCityStatusChange(c, next)}
                  onDelete={(c) => void handleDeleteCity(c)}
                />
              ))}
            </ul>
          )}
        </div>
      </Card>
    );
  }

  // Visão: Detalhe do país
  if (selectedCountry) {
    const countryCities = cities.filter((c) => c.countryIso2 === selectedCountry.iso2);
    const countryCityIds = new Set(countryCities.map((c) => c.id));
    const relatedTripIds = new Set(
      tripDestinations.filter((d) => countryCityIds.has(d.cityId)).map((d) => d.tripId),
    );
    const relatedTrips = trips.filter((t) => relatedTripIds.has(t.id));
    const completedTrips = relatedTrips.filter((t) => t.status === 'concluida');
    const countrySubdivisions = subdivisions.filter(
      (s) => s.countryIso2 === selectedCountry.iso2,
    );
    const countryWishes = wishes.filter((w) => w.countryIso2 === selectedCountry.iso2);

    const handleAddQuickWish = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!wishTitle.trim()) return;
      await addCountryWish({
        countryIso2: selectedCountry.iso2,
        titulo: wishTitle.trim(),
        prioridade: 'media',
      });
      toast.success(`Desejo "${wishTitle.trim()}" adicionado.`);
      setWishTitle('');
      setWishDraftOpen(false);
    };

    return (
      <Card className="flex flex-col gap-4 max-h-[620px] overflow-y-auto">
        <div>
          <button
            type="button"
            onClick={() => {
              onSelectSubdivision(null);
              onSelectCountry(null);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Todos os países
          </button>

          <div className="mt-3 flex items-center gap-2">
            <SectionLabel>{selectedCountry.continente}</SectionLabel>
            {selectedCountry.isTerritorio && <Badge>território</Badge>}
          </div>

          <h2 className="mt-0.5 font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {selectedCountry.nome}
          </h2>
        </div>

        <StatusSegmentedControl
          currentStatus={selectedCountry.status}
          onChange={(next) => void handleCountryStatusChange(selectedCountry, next)}
        />

        <p className="text-xs text-[var(--text-muted)]">
          O status é sempre definido por você — planejar uma viagem não marca o país como visitado.
        </p>

        {/* Card de visto para brasileiros */}
        <div className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <FileQuestion
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {selectedCountry.visaBR
                    ? selectedCountry.visaBR.semVisto
                      ? 'Visto para brasileiros: dispensado'
                      : 'Visto para brasileiros: exigido'
                    : 'Visto para brasileiros: ainda não registrado'}
                </p>
                {selectedCountry.visaBR ? (
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    {selectedCountry.visaBR.soComRG && 'Entra com RG · '}
                    {selectedCountry.visaBR.permanenciaDias
                      ? `até ${selectedCountry.visaBR.permanenciaDias} dias · `
                      : ''}
                    {selectedCountry.visaBR.conferidoEm
                      ? `conferido em ${formatShortDate(selectedCountry.visaBR.conferidoEm)}`
                      : 'sem data'}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Registre aqui mesmo, sem precisar de viagem. As viagens para este país usam essa
                    informação.
                  </p>
                )}
              </div>
            </div>
            <Button size="sm" onClick={() => onOpenVisaModal(selectedCountry)}>
              {selectedCountry.visaBR ? 'Editar' : 'Definir'}
            </Button>
          </div>

          {selectedCountry.visaBR && selectedCountry.visaBR.requisitos.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {selectedCountry.visaBR.requisitos.map((req) => (
                <Badge key={req}>{req}</Badge>
              ))}
            </div>
          )}
        </div>

        {/* Visitas e Viagens */}
        <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3">
          <div>
            <SectionLabel>Visitas</SectionLabel>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {completedTrips.length > 0
                ? completedTrips
                    .map((t) => formatPeriodRange(t.inicio, t.fim, t.dataEmAberto))
                    .join('; ')
                : 'sem datas registradas'}
            </p>
          </div>
          <div>
            <SectionLabel>Viagens</SectionLabel>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {relatedTrips.length > 0 ? `${relatedTrips.length} vinculada(s)` : 'nenhuma'}
            </p>
          </div>
        </div>

        {/* Subdivisões (Brasil 27 / Reino Unido 4) */}
        {countrySubdivisions.length > 0 && (
          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <SectionLabel>
                {selectedCountry.iso2 === 'BR' ? 'Estados do Brasil' : 'Nações do Reino Unido'}
              </SectionLabel>
              <span className="text-[11px] text-[var(--text-muted)]">
                {
                  countrySubdivisions.filter(
                    (s) => s.status === 'visitado' || s.status === 'explorado',
                  ).length
                }
                /{countrySubdivisions.length}
              </span>
            </div>
            <ul className="max-h-40 space-y-1 overflow-y-auto pr-1">
              {countrySubdivisions.map((sub) => (
                <li key={sub.id}>
                  <button
                    type="button"
                    onClick={() => onSelectSubdivision(sub.id)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-[var(--text-primary)]">
                      <span
                        className={cn(
                          'h-2.5 w-2.5 rounded-full border',
                          STATUS_DOT_STYLE[sub.status],
                        )}
                      />
                      {sub.nome}
                    </span>
                    {sub.status !== 'nao_visitado' && (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {COUNTRY_STATUS_META[sub.status].shortLabel}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Cidades e regiões */}
        <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <SectionLabel>Cidades e regiões</SectionLabel>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onOpenNewCityModal(selectedCountry.iso2)}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Cidade
            </Button>
          </div>

          {countryCities.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Nenhuma cidade cadastrada.</p>
          ) : (
            <ul className="space-y-1.5">
              {countryCities.map((city) => (
                <CityListItem
                  key={city.id}
                  city={city}
                  onStatusChange={(c, next) => void handleCityStatusChange(c, next)}
                  onDelete={(c) => void handleDeleteCity(c)}
                />
              ))}
            </ul>
          )}
        </div>

        {/* Viagens relacionadas */}
        <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <SectionLabel>Viagens relacionadas</SectionLabel>
            <Link to="/viagens?nova=1">
              <Button variant="secondary" size="sm">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Planejar viagem
              </Button>
            </Link>
          </div>
          {relatedTrips.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Nenhuma viagem passa por aqui.</p>
          ) : (
            <ul className="space-y-1.5">
              {relatedTrips.map((trip) => (
                <li key={trip.id}>
                  <Link
                    to={`/viagens/${trip.id}/resumo`}
                    className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--primary)] hover:underline"
                  >
                    {trip.nome}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Lista de desejos */}
        <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <SectionLabel>Lista de desejos</SectionLabel>
            <button
              type="button"
              onClick={() => setWishDraftOpen((prev) => !prev)}
              className="text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
            >
              + Adicionar um desejo
            </button>
          </div>

          {wishDraftOpen && (
            <form onSubmit={handleAddQuickWish} className="flex gap-2">
              <input
                type="text"
                value={wishTitle}
                onChange={(e) => setWishTitle(e.target.value)}
                placeholder={`Ex.: conhecer ${selectedCountry.nome}`}
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
              />
              <Button type="submit" size="sm">
                Salvar
              </Button>
            </form>
          )}

          {countryWishes.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Nenhum item na lista de desejos.</p>
          ) : (
            <ul className="space-y-1">
              {countryWishes.map((w) => (
                <li
                  key={w.id}
                  className="rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  {w.titulo}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    );
  }

  // Visão padrão: Lista de Países e territórios
  return (
    <Card className="flex flex-col gap-3 max-h-[620px]">
      <div>
        <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
          Países e territórios
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Clique num país no mapa ou escolha na lista. A seleção também funciona pelo teclado.
        </p>
      </div>

      <label className="relative block">
        <span className="sr-only">Filtrar países por nome</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          placeholder="Filtrar por nome..."
          className="w-full rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
      </label>

      <div className="flex-1 overflow-y-auto pr-1">
        {filteredCountries.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-muted)]">
            Nenhum país ou território corresponde ao filtro.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]" role="list">
            {filteredCountries.map((country) => (
              <li key={country.iso2}>
                <button
                  type="button"
                  onClick={() => onSelectCountry(country.iso2)}
                  className="flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs transition hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        'h-2.5 w-2.5 shrink-0 rounded-full border',
                        STATUS_DOT_STYLE[country.status],
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {country.nome}
                    </span>
                    {country.isTerritorio && (
                      <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                        território
                      </span>
                    )}
                  </span>

                  {country.status !== 'nao_visitado' && (
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                      {COUNTRY_STATUS_META[country.status].label}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
