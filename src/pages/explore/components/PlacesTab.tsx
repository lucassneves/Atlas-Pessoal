import { memo } from 'react';
import { calculateDistanceKm, formatDistanceFromHome } from '@/config/mapSources';
import {
  PLACE_CATEGORY_LABELS,
  PLACE_PRIORITY_LABELS,
  PLACE_STATUS_LABELS,
} from '@/db/placeActivityActions';
import { PlacePinBadge } from '@/components/places/PlacePinBadge';
import type { PlaceGroupBy } from '@/pages/explore/hooks/usePlaceFilters';
import type { City, Country, Place, PlaceCategory, PlaceStatus, Trip } from '@/types/models';
import { cn } from '@/utils/cn';

const PlaceListItem = memo(function PlaceListItem({
  place,
  cityName,
  countryName,
  tripName,
  distanceKm,
  selected,
  onSelect,
}: {
  place: Place;
  cityName?: string;
  countryName?: string;
  tripName?: string;
  distanceKm: number;
  selected: boolean;
  onSelect: (place: Place) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(place)}
        className={cn(
          'flex w-full items-start gap-2.5 px-2 py-2.5 text-left transition hover:bg-[var(--bg-subtle)] cursor-pointer',
          selected && 'bg-[var(--bg-subtle)] rounded-xl',
        )}
      >
        <PlacePinBadge place={place} size="sm" className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{place.nome}</p>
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
            {formatDistanceFromHome(distanceKm)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] truncate">
            {PLACE_STATUS_LABELS[place.situacao]} · {PLACE_PRIORITY_LABELS[place.prioridade]}
            {tripName ? ` · ${tripName}` : ''}
          </p>
        </div>
      </button>
    </li>
  );
});

interface PlacesTabProps {
  trips: Trip[];
  availableGroups: string[];
  tripFilter: string;
  onTripFilterChange: (val: string) => void;
  statusFilter: PlaceStatus | '';
  onStatusFilterChange: (val: PlaceStatus | '') => void;
  categoryFilter: PlaceCategory | '';
  onCategoryFilterChange: (val: PlaceCategory | '') => void;
  groupFilter: string;
  onGroupFilterChange: (val: string) => void;
  groupBy: PlaceGroupBy;
  onGroupByChange: (val: PlaceGroupBy) => void;
  filteredPlacesCount: number;
  groupedPlaceSections: Array<{
    key: string;
    title: string;
    category?: PlaceCategory;
    items: Place[];
  }>;
  cityById: Map<string, City>;
  countryByIso2: Map<string, Country>;
  tripById: Map<string, Trip>;
  homeCoords: { lat: number; lon: number };
  selectedPlaceId: string | null;
  onSelectPlace: (place: Place) => void;
}

export function PlacesTab({
  trips,
  availableGroups,
  tripFilter,
  onTripFilterChange,
  statusFilter,
  onStatusFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  groupFilter,
  onGroupFilterChange,
  groupBy,
  onGroupByChange,
  filteredPlacesCount,
  groupedPlaceSections,
  cityById,
  countryByIso2,
  tripById,
  homeCoords,
  selectedPlaceId,
  onSelectPlace,
}: PlacesTabProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <select
          aria-label="Filtrar por viagem"
          value={tripFilter}
          onChange={(e) => onTripFilterChange(e.target.value)}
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
          onChange={(e) => onStatusFilterChange(e.target.value as PlaceStatus | '')}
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
          onChange={(e) => onCategoryFilterChange(e.target.value as PlaceCategory | '')}
          className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-[11px]"
        >
          <option value="">Todas as categorias</option>
          {(Object.entries(PLACE_CATEGORY_LABELS) as [PlaceCategory, string][]).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por coleção"
          value={groupFilter}
          onChange={(e) => onGroupFilterChange(e.target.value)}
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
          onChange={(e) => onGroupByChange(e.target.value as PlaceGroupBy)}
          className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
        >
          <option value="flat">Lista A–Z</option>
          <option value="categoria">Por categoria</option>
          <option value="grupo">Por coleção</option>
          <option value="cidade">Por cidade</option>
        </select>
      </label>

      <div className="flex-1 overflow-y-auto pr-1">
        {filteredPlacesCount === 0 ? (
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
                      {section.category && <PlacePinBadge categoria={section.category} size="xs" />}
                      <span className="truncate">{section.title}</span>
                    </span>
                    <span>{section.items.length}</span>
                  </div>
                )}

                <ul className="divide-y divide-[var(--border-subtle)]">
                  {section.items.map((place) => (
                    <PlaceListItem
                      key={place.id}
                      place={place}
                      cityName={place.cityId ? cityById.get(place.cityId)?.nome : undefined}
                      countryName={countryByIso2.get(place.countryIso2)?.nome}
                      tripName={place.tripId ? tripById.get(place.tripId)?.nome : undefined}
                      distanceKm={calculateDistanceKm(homeCoords, {
                        lat: place.lat,
                        lon: place.lon,
                      })}
                      selected={selectedPlaceId === place.id}
                      onSelect={onSelectPlace}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
