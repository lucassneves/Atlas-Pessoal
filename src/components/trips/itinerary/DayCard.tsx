import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  AlertTriangle,
  BedDouble,
  Check,
  ChevronDown,
  ChevronUp,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Trash2,
  Umbrella,
} from 'lucide-react';
import {
  BOOKING_STATUS_BADGE,
  BOOKING_STATUS_LABELS,
  TRANSPORT_TYPE_LABELS,
  doesLegCoverNight,
} from '@/db/bookingActions';
import {
  ACTIVITY_STATUS_LABELS,
  PLACE_CATEGORY_LABELS,
  PLACE_PRIORITY_LABELS,
} from '@/db/placeActivityActions';
import { TransportTypeIcon } from '@/components/trips/TransportTypeIcon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Activity, City, Lodging, Place, TransitNight, TransportLeg } from '@/types/models';
import { formatDurationMinutes } from '@/utils/format';
import {
  findNearbyPlaceSuggestions,
  type ItineraryConflictDetectionResult,
} from '@/utils/itineraryIntelligence';
import { evaluateOperatingHours } from '@/utils/operatingHours';
import type { TripDayOption } from '@/utils/tripDays';
import { ACTIVITY_BADGE_VARIANT, PERIOD_LABELS } from './constants';

interface DayCardProps {
  day: TripDayOption;
  tripActivities: Activity[];
  allPlaces: Place[];
  cities: City[];
  transportLegs: TransportLeg[];
  lodgings: Lodging[];
  transitNights?: TransitNight[];
  cityById: Map<string, City>;
  placeById: Map<string, Place>;
  conflicts: ItineraryConflictDetectionResult;
  raioSugestaoKm: number;
  onNewActivity: (dateISO: string, cityId?: string) => void;
  onEditActivity: (act: Activity) => void;
  onDeleteActivity: (act: Activity) => Promise<void>;
  onIgnoreConflict: (activityId: string | undefined, conflictId: string) => Promise<void>;
  onAddNearbyPlace: (place: Place, dateISO: string) => Promise<void>;
}

export function DayCard({
  day,
  tripActivities,
  allPlaces,
  cities,
  transportLegs,
  lodgings,
  transitNights = [],
  cityById,
  placeById,
  conflicts,
  raioSugestaoKm,
  onNewActivity,
  onEditActivity,
  onDeleteActivity,
  onIgnoreConflict,
  onAddNearbyPlace,
}: DayCardProps) {
  const [nearbyOpen, setNearbyOpen] = useState(true);

  const dayActivities = useMemo(
    () =>
      tripActivities
        .filter((a) => a.data === day.dateISO)
        .sort((a, b) => {
          if (a.inicio && b.inicio) return a.inicio.localeCompare(b.inicio);
          if (a.inicio) return -1;
          if (b.inicio) return 1;
          return (a.ordem ?? 0) - (b.ordem ?? 0);
        }),
    [tripActivities, day.dateISO],
  );

  const departuresToday = useMemo(
    () => transportLegs.filter((l) => l.partidaISO.slice(0, 10) === day.dateISO),
    [transportLegs, day.dateISO],
  );
  const arrivalsToday = useMemo(
    () => transportLegs.filter((l) => l.chegadaISO.slice(0, 10) === day.dateISO),
    [transportLegs, day.dateISO],
  );
  const overnightLegs = useMemo(
    () => transportLegs.filter((l) => doesLegCoverNight(l, day.dateISO)),
    [transportLegs, day.dateISO],
  );
  const manualTransitToday = useMemo(
    () => transitNights.find((n) => n.data === day.dateISO),
    [transitNights, day.dateISO],
  );

  const checkInsToday = useMemo(
    () => lodgings.filter((l) => l.situacao !== 'cancelada' && l.checkIn.slice(0, 10) === day.dateISO),
    [lodgings, day.dateISO],
  );
  const checkOutsToday = useMemo(
    () => lodgings.filter((l) => l.situacao !== 'cancelada' && l.checkOut.slice(0, 10) === day.dateISO),
    [lodgings, day.dateISO],
  );
  const sleepLodging = useMemo(
    () =>
      lodgings.find(
        (l) =>
          l.situacao !== 'cancelada' &&
          day.dateISO >= l.checkIn.slice(0, 10) &&
          day.dateISO < l.checkOut.slice(0, 10),
      ),
    [lodgings, day.dateISO],
  );

  const hasAnyEntry =
    departuresToday.length > 0 ||
    arrivalsToday.length > 0 ||
    checkInsToday.length > 0 ||
    checkOutsToday.length > 0 ||
    dayActivities.length > 0;

  const dayOverloadAlerts = useMemo(
    () => (conflicts.byDate.get(day.dateISO) ?? []).filter((c) => c.kind === 'overloaded_day'),
    [conflicts, day.dateISO],
  );

  const nearbyPlaces = useMemo(
    () =>
      findNearbyPlaceSuggestions({
        dayActivities,
        tripActivities,
        allPlaces,
        cities,
        radiusKm: raioSugestaoKm,
      }),
    [dayActivities, tripActivities, allPlaces, cities, raioSugestaoKm],
  );

  return (
    <Card className="p-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3">
        <div>
          <SectionLabel>
            Dia {day.dayNumber} · {day.cityName ?? 'Cidade a definir'}
          </SectionLabel>
          <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
            {day.longDateLabel}
          </h3>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => onNewActivity(day.dateISO, day.cityId)}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Atividade
        </Button>
      </div>

      {dayOverloadAlerts.map((alert) => (
        <div
          key={alert.id}
          className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-5 py-2 text-xs text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
            {alert.message}
          </span>
          <button
            type="button"
            onClick={() => void onIgnoreConflict(alert.activityId, alert.id)}
            className="text-[11px] font-medium text-[var(--primary)] hover:underline cursor-pointer"
          >
            Ignorar este alerta
          </button>
        </div>
      ))}

      <div className="divide-y divide-[var(--border-subtle)]">
        {/* Partidas de voo/transporte */}
        {departuresToday.map((leg) => (
          <div
            key={`dep-${leg.id}`}
            className="flex items-start justify-between gap-3 px-5 py-3 text-xs"
          >
            <div className="flex items-start gap-3">
              <span className="w-14 shrink-0 font-semibold text-[var(--text-secondary)]">
                {DateTime.fromISO(leg.partidaISO).toFormat('HH:mm')}
              </span>
              <div>
                <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <TransportTypeIcon tipo={leg.tipo} className="h-3.5 w-3.5 text-[var(--primary)]" />
                  {leg.companhia} {leg.numero} — {leg.origem.iata ?? leg.origem.nome} →{' '}
                  {leg.destino.iata ?? leg.destino.nome}
                </p>
                <p className="text-[var(--text-muted)]">Partida ({leg.origem.tz})</p>
              </div>
            </div>
            <Badge variant={BOOKING_STATUS_BADGE[leg.situacao]}>
              {BOOKING_STATUS_LABELS[leg.situacao]}
            </Badge>
          </div>
        ))}

        {/* Chegadas de voo/transporte */}
        {arrivalsToday.map((leg) => (
          <div
            key={`arr-${leg.id}`}
            className="flex items-start justify-between gap-3 px-5 py-3 text-xs"
          >
            <div className="flex items-start gap-3">
              <span className="w-14 shrink-0 font-semibold text-[var(--text-secondary)]">
                {DateTime.fromISO(leg.chegadaISO).toFormat('HH:mm')}
              </span>
              <div>
                <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <TransportTypeIcon tipo={leg.tipo} className="h-3.5 w-3.5 text-[var(--primary)]" />
                  {leg.companhia} {leg.numero} — {leg.origem.iata ?? leg.origem.nome} →{' '}
                  {leg.destino.iata ?? leg.destino.nome}
                </p>
                <p className="text-[var(--text-muted)]">Chegada ({leg.destino.tz})</p>
              </div>
            </div>
            <Badge variant={BOOKING_STATUS_BADGE[leg.situacao]}>
              {BOOKING_STATUS_LABELS[leg.situacao]}
            </Badge>
          </div>
        ))}

        {/* Check-out e Check-in de hospedagem */}
        {checkOutsToday.map((l) => (
          <div
            key={`co-${l.id}`}
            className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs"
          >
            <div className="flex items-center gap-3">
              <span className="w-14 shrink-0 text-[var(--text-muted)]">
                {l.checkOut.includes('T') ? l.checkOut.slice(11, 16) : '~11:00'}
              </span>
              <span className="font-medium text-[var(--text-primary)]">
                Check-out · {l.nome}
              </span>
            </div>
            <Badge variant={BOOKING_STATUS_BADGE[l.situacao]}>
              {BOOKING_STATUS_LABELS[l.situacao]}
            </Badge>
          </div>
        ))}

        {checkInsToday.map((l) => (
          <div
            key={`ci-${l.id}`}
            className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs"
          >
            <div className="flex items-center gap-3">
              <span className="w-14 shrink-0 text-[var(--text-muted)]">
                {l.checkIn.includes('T') ? l.checkIn.slice(11, 16) : '~15:00'}
              </span>
              <span className="font-medium text-[var(--text-primary)]">
                Check-in · {l.nome}
              </span>
            </div>
            <Badge variant={BOOKING_STATUS_BADGE[l.situacao]}>
              {BOOKING_STATUS_LABELS[l.situacao]}
            </Badge>
          </div>
        ))}

        {/* Atividades do dia */}
        {dayActivities.map((act) => {
          const linkedPlace = act.placeId ? placeById.get(act.placeId) : undefined;
          const opEval = evaluateOperatingHours(
            act.data,
            act.horario ?? linkedPlace?.horario,
            act.diasFecha ?? linkedPlace?.diasFecha ?? [],
          );
          const cityName = act.cityId ? cityById.get(act.cityId)?.nome : undefined;
          const leftTime =
            act.inicio || (act.periodo ? PERIOD_LABELS[act.periodo] : '~Sem hora');
          const actConflicts = conflicts.byActivityId.get(act.id) ?? [];

          return (
            <div
              key={act.id}
              className="flex items-start justify-between gap-3 px-5 py-3.5 text-xs hover:bg-[var(--bg-subtle)]"
            >
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-14 shrink-0 font-semibold text-[var(--text-secondary)]">
                  {leftTime}
                </span>

                <div className="min-w-0 space-y-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                    {act.situacao === 'realizada' && (
                      <Check className="h-3.5 w-3.5 text-[var(--primary)]" />
                    )}
                    <span>{act.titulo}</span>
                    {act.rascunho && <Badge>Rascunho</Badge>}
                  </p>

                  <p className="text-[var(--text-muted)]">
                    {PLACE_CATEGORY_LABELS[act.categoria]} ·{' '}
                    {PLACE_PRIORITY_LABELS[act.prioridade]}
                    {cityName ? ` · ${cityName}` : ''}
                    {act.fim ? ` · até ${act.fim}` : ''}
                    {act.duracaoMin ? ` · ${formatDurationMinutes(act.duracaoMin)}` : ''}
                  </p>

                  {opEval.status !== 'unknown' && (
                    <p
                      className={
                        opEval.status === 'closed'
                          ? 'inline-flex items-center gap-1 font-medium text-[var(--chip-alert-fg)]'
                          : 'font-medium text-[var(--text-secondary)]'
                      }
                    >
                      {opEval.status === 'closed' && (
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {opEval.label}
                    </p>
                  )}

                  {act.deslocamento && (
                    <p className="text-[var(--text-secondary)]">
                      {act.deslocamento.origem} → aqui · {act.deslocamento.meio}
                      {act.deslocamento.minutos ? ` · ${act.deslocamento.minutos} min` : ''}
                    </p>
                  )}

                  {act.boaParaChuva && (
                    <p className="inline-flex items-center gap-1 text-[var(--primary)]">
                      <Umbrella className="h-3 w-3" aria-hidden="true" />
                      Boa para chuva
                    </p>
                  )}

                  {linkedPlace && (
                    <div>
                      <Link
                        to={`/explorar?placeId=${linkedPlace.id}`}
                        className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        ver no mapa
                      </Link>
                    </div>
                  )}

                  {actConflicts.length > 0 && (
                    <div className="mt-1.5 space-y-1">
                      {actConflicts.map((conflict) => (
                        <div
                          key={conflict.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] text-[var(--text-primary)]"
                        >
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle
                              className="h-3 w-3 shrink-0 text-amber-600"
                              aria-hidden="true"
                            />
                            {conflict.message}
                          </span>
                          <button
                            type="button"
                            onClick={() => void onIgnoreConflict(act.id, conflict.id)}
                            className="font-medium text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            Ignorar este alerta
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-2">
                <Badge variant={ACTIVITY_BADGE_VARIANT[act.situacao]}>
                  {ACTIVITY_STATUS_LABELS[act.situacao]}
                </Badge>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onEditActivity(act)}
                    aria-label={`Editar ${act.titulo}`}
                    className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteActivity(act)}
                    aria-label={`Excluir ${act.titulo}`}
                    className="rounded-lg p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {!hasAnyEntry && (
          <p className="px-5 py-4 text-xs text-[var(--text-muted)]">
            {day.cityName
              ? 'Nenhuma atividade registrada para este dia.'
              : 'Cidade ainda não registrada.'}
          </p>
        )}
      </div>

      {/* Sugestões por proximidade (Perto deste dia) */}
      {nearbyPlaces.length > 0 && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/60 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setNearbyOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-[var(--primary)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              Perto deste dia ({nearbyPlaces.length} dentro de {raioSugestaoKm} km)
            </span>
            {nearbyOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {nearbyOpen && (
            <ul className="mt-2 space-y-1.5">
              {nearbyPlaces.map((sug) => (
                <li
                  key={sug.place.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-solid)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)] truncate">
                      {sug.place.nome}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {new Intl.NumberFormat('pt-BR', {
                        maximumFractionDigits: 1,
                      }).format(sug.distanceKm)}{' '}
                      km de {sug.anchorTitle}
                      {sug.cityName ? ` · ${sug.cityName}` : ''}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void onAddNearbyPlace(sug.place, day.dateISO)}
                  >
                    Adicionar ao dia
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Rodapé Dormir / Noite em trânsito */}
      {(sleepLodging || overnightLegs.length > 0 || manualTransitToday) && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-2.5 text-xs text-[var(--text-secondary)] space-y-1">
          {overnightLegs.map((leg) => (
            <p key={`transit-${leg.id}`} className="flex flex-wrap items-center gap-1.5">
              <TransportTypeIcon tipo={leg.tipo} className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>
                Noite em trânsito: {leg.companhia} {leg.numero} —{' '}
                {leg.origem.iata ?? leg.origem.nome} → {leg.destino.iata ?? leg.destino.nome}
              </span>
            </p>
          ))}
          {manualTransitToday && (
            <p className="flex flex-wrap items-center gap-1.5">
              <TransportTypeIcon
                tipo={manualTransitToday.meio}
                className="h-3.5 w-3.5 text-[var(--primary)]"
              />
              <span>
                Noite em trânsito ({TRANSPORT_TYPE_LABELS[manualTransitToday.meio]})
                {manualTransitToday.nota ? ` — ${manualTransitToday.nota}` : ''}
              </span>
            </p>
          )}
          {sleepLodging && (
            <p className="flex flex-wrap items-center gap-1.5">
              <BedDouble className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>
                Dormir:{' '}
                <strong className="text-[var(--text-primary)]">{sleepLodging.nome}</strong>
              </span>
              {typeof sleepLodging.lat === 'number' && typeof sleepLodging.lon === 'number' && (
                <Link
                  to={`/explorar?lat=${sleepLodging.lat}&lon=${
                    sleepLodging.lon
                  }&label=${encodeURIComponent(sleepLodging.nome)}`}
                  className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                >
                  · <MapPin className="h-3 w-3" aria-hidden="true" />
                  ver no mapa
                </Link>
              )}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
