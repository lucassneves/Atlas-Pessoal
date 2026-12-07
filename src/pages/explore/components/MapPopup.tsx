import { Link } from 'react-router-dom';
import {
  Clock,
  ExternalLink,
  Home,
  MapPin,
  Pencil,
  Route,
  Tag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { calculateDistanceKm, formatDistanceFromHome } from '@/config/mapSources';
import {
  PLACE_CATEGORY_LABELS,
  PLACE_PRIORITY_LABELS,
  PLACE_STATUS_LABELS,
} from '@/db/placeActivityActions';
import { PlacePinBadge } from '@/components/places/PlacePinBadge';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { ActivePointDraft } from '@/pages/explore/types';
import type { Place } from '@/types/models';
import { formatMoney, formatShortDate } from '@/utils/format';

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
          <SectionLabel>
            {draft.typeLabel || (draft.title ? 'Local encontrado' : 'Ponto no mapa')}
          </SectionLabel>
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
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {(draft.openingHours || draft.website) && (
        <div className="space-y-1 text-[11px] text-[var(--text-secondary)]">
          {draft.openingHours && (
            <p className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <span className="break-words">{draft.openingHours}</span>
            </p>
          )}
          {draft.website && (
            <div>
              <a
                href={draft.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1 text-[var(--primary)] hover:underline"
              >
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{draft.website}</span>
              </a>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" onClick={onMarkPin}>
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          Marcar pin
        </Button>
        <Button variant="secondary" size="sm" onClick={onMarkCity}>
          Marcar cidade aqui
        </Button>
        <Button variant="secondary" size="sm" onClick={onSetHome}>
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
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
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {(place.horario?.geral || place.custo) && (
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-primary)]">
          {place.horario?.geral && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
              {place.horario.geral}
            </span>
          )}
          {place.custo && (
            <span className="inline-flex items-center gap-1 font-medium">
              <Ticket className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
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
              <Route className="h-3 w-3" aria-hidden="true" />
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
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{place.links[0]}</span>
        </a>
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Pencil className="h-3 w-3" aria-hidden="true" />
          Editar
        </Button>
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Route className="h-3 w-3" aria-hidden="true" />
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
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

interface MapPopupProps {
  selectedPlace: Place | null;
  emptyPointDraft: ActivePointDraft | null;
  popupScreenPos: { x: number; y: number } | null;
  countryName?: string;
  cityName?: string;
  tripName?: string;
  linkedActivityDate?: string;
  homeCoords: { lat: number; lon: number };
  onCloseSelectedPlace: () => void;
  onCloseEmptyDraft: () => void;
  onEditPlace: (place: Place) => void;
  onMovePlace: (placeId: string) => void;
  onDeletePlace: (place: Place) => void;
  onMarkPinFromDraft: (draft: ActivePointDraft) => void;
  onMarkCityFromDraft: (draft: ActivePointDraft) => void;
  onSetHomeFromDraft: (draft: ActivePointDraft) => void;
}

export function MapPopup({
  selectedPlace,
  emptyPointDraft,
  popupScreenPos,
  countryName,
  cityName,
  tripName,
  linkedActivityDate,
  homeCoords,
  onCloseSelectedPlace,
  onCloseEmptyDraft,
  onEditPlace,
  onMovePlace,
  onDeletePlace,
  onMarkPinFromDraft,
  onMarkCityFromDraft,
  onSetHomeFromDraft,
}: MapPopupProps) {
  if (!selectedPlace && !emptyPointDraft) return null;

  return (
    <div
      role="dialog"
      aria-label={selectedPlace ? `Detalhes de ${selectedPlace.nome}` : 'Ponto selecionado no mapa'}
      style={
        popupScreenPos
          ? {
              left: `clamp(16px, ${popupScreenPos.x - 140}px, calc(100% - 306px))`,
              top: `clamp(58px, ${popupScreenPos.y - 210}px, calc(100% - 220px))`,
            }
          : { left: 16, bottom: 16 }
      }
      className="atlas-card absolute z-20 w-[290px] bg-[var(--bg-card-solid)]/96 p-4 shadow-2xl"
    >
      {selectedPlace ? (
        <SavedPlacePopup
          place={selectedPlace}
          countryName={countryName}
          cityName={cityName}
          tripName={tripName}
          linkedActivityDate={linkedActivityDate}
          homeCoords={homeCoords}
          onClose={onCloseSelectedPlace}
          onEdit={() => onEditPlace(selectedPlace)}
          onMove={() => onMovePlace(selectedPlace.id)}
          onDelete={() => onDeletePlace(selectedPlace)}
        />
      ) : (
        emptyPointDraft && (
          <EmptyPointPopup
            draft={emptyPointDraft}
            onClose={onCloseEmptyDraft}
            onMarkPin={() => onMarkPinFromDraft(emptyPointDraft)}
            onMarkCity={() => onMarkCityFromDraft(emptyPointDraft)}
            onSetHome={() => onSetHomeFromDraft(emptyPointDraft)}
          />
        )
      )}
    </div>
  );
}
