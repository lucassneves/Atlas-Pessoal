import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  AlertTriangle,
  BedDouble,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  MapPin,
  Navigation,
  Pencil,
  Plane,
  Plus,
  Sparkles,
  Trash2,
  Umbrella,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { BOOKING_STATUS_BADGE, BOOKING_STATUS_LABELS } from '@/db/bookingActions';
import { buildTripIcs, downloadTextFile } from '@/services/exportService';
import {
  ACTIVITY_STATUS_LABELS,
  PLACE_CATEGORY_LABELS,
  PLACE_PRIORITY_LABELS,
  addSuggestionToItinerary,
  deleteActivity,
  ignoreActivityAlert,
  importPlaceToItinerary,
  restoreActivity,
} from '@/db/placeActivityActions';
import { ActivityFormModal } from '@/components/trips/ActivityFormModal';
import { EmptyState } from '@/components/layout/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type {
  Activity,
  ActivityStatus,
  City,
  Lodging,
  Place,
  TransportLeg,
  Trip,
  TripDestination,
} from '@/types/models';
import { formatDurationMinutes, formatLongDate } from '@/utils/format';
import {
  detectItineraryConflicts,
  findNearbyPlaceSuggestions,
} from '@/utils/itineraryIntelligence';
import { evaluateOperatingHours } from '@/utils/operatingHours';
import { buildTripDayOptions } from '@/utils/tripDays';

interface TripItineraryTabProps {
  trip: Trip;
  activities: Activity[];
  allActivities: Activity[];
  allPlaces: Place[];
  cities: City[];
  destinations: TripDestination[];
  transportLegs: TransportLeg[];
  lodgings: Lodging[];
  limiteDiaCargaH?: number;
  raioSugestaoKm?: number;
}

const PERIOD_LABELS: Record<'manha' | 'tarde' | 'noite', string> = {
  manha: '~Manhã',
  tarde: '~Tarde',
  noite: '~Noite',
};

const ACTIVITY_BADGE_VARIANT: Record<
  ActivityStatus,
  'planning' | 'reserved' | 'done' | 'cancelled' | 'neutral'
> = {
  planejada: 'planning',
  reservada: 'reserved',
  realizada: 'done',
  cancelada: 'cancelled',
  nao_realizada: 'neutral',
};

export function TripItineraryTab({
  trip,
  activities,
  allActivities,
  allPlaces,
  cities,
  destinations,
  transportLegs,
  lodgings,
  limiteDiaCargaH = 10,
  raioSugestaoKm = 3,
}: TripItineraryTabProps) {
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [defaultActivityDate, setDefaultActivityDate] = useState<string | undefined>();
  const [defaultActivityCityId, setDefaultActivityCityId] = useState<string | undefined>();

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importPlaceId, setImportPlaceId] = useState('');
  const [importDateChoice, setImportDateChoice] = useState('sem_data');
  const [suggestionDateById, setSuggestionDateById] = useState<Record<string, string>>({});
  const [openNearbyByDate, setOpenNearbyByDate] = useState<Record<string, boolean>>({});

  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    for (const c of cities) map.set(c.id, c);
    return map;
  }, [cities]);

  const placeById = useMemo(() => {
    const map = new Map<string, Place>();
    for (const p of allPlaces) map.set(p.id, p);
    return map;
  }, [allPlaces]);

  const dayOptions = useMemo(
    () => buildTripDayOptions(trip, destinations, cities),
    [trip, destinations, cities],
  );

  const counters = useMemo(() => {
    const planned = activities.filter((a) => a.situacao === 'planejada').length;
    const reserved = activities.filter((a) => a.situacao === 'reservada').length;
    const done = activities.filter((a) => a.situacao === 'realizada').length;
    const notDone = activities.filter((a) => a.situacao === 'nao_realizada').length;
    const cancelled = activities.filter((a) => a.situacao === 'cancelada').length;
    return { total: activities.length, planned, reserved, done, notDone, cancelled };
  }, [activities]);

  // Pins desta viagem que ainda não têm atividade neste roteiro
  const tripImportablePlaces = useMemo(() => {
    const linkedPlaceIds = new Set(activities.map((a) => a.placeId).filter(Boolean));
    return allPlaces.filter(
      (p) => !p.isCasa && p.tripId === trip.id && !linkedPlaceIds.has(p.id),
    );
  }, [allPlaces, activities, trip.id]);

  // Regra 16: Atividades 'nao_realizada' e lugares 'quero_conhecer' de outras viagens nas mesmas cidades/países
  const previousTripSuggestions = useMemo(() => {
    const tripCityIds = new Set(destinations.map((d) => d.cityId));
    const tripCountryIso2s = new Set(
      destinations.map((d) => cityById.get(d.cityId)?.countryIso2).filter(Boolean),
    );
    if (tripCityIds.size === 0) return [];

    const alreadyInThisTrip = new Set(
      activities.map((a) => a.origemSugestaoId ?? a.placeId ?? a.titulo.toLowerCase()),
    );

    const results: Array<
      | { id: string; title: string; subtitle: string; kind: 'activity'; activity: Activity }
      | { id: string; title: string; subtitle: string; kind: 'place'; place: Place }
    > = [];

    for (const act of allActivities) {
      if (act.tripId === trip.id || act.situacao !== 'nao_realizada') continue;
      const actCountry = act.cityId ? cityById.get(act.cityId)?.countryIso2 : undefined;
      const matches =
        (act.cityId && tripCityIds.has(act.cityId)) ||
        (actCountry && tripCountryIso2s.has(actCountry));
      if (!matches) continue;
      if (alreadyInThisTrip.has(act.id) || alreadyInThisTrip.has(act.titulo.toLowerCase())) continue;

      results.push({
        id: `sug-act-${act.id}`,
        title: act.titulo,
        subtitle: `Não realizada anteriormente${
          act.cityId ? ` · ${cityById.get(act.cityId)?.nome ?? ''}` : ''
        }`,
        kind: 'activity',
        activity: act,
      });
    }

    for (const p of allPlaces) {
      if (p.isCasa || p.tripId === trip.id || p.situacao !== 'quero_conhecer') continue;
      const matches =
        (p.cityId && tripCityIds.has(p.cityId)) || tripCountryIso2s.has(p.countryIso2);
      if (!matches) continue;
      if (alreadyInThisTrip.has(p.id) || alreadyInThisTrip.has(p.nome.toLowerCase())) continue;

      results.push({
        id: `sug-place-${p.id}`,
        title: p.nome,
        subtitle: `Quero conhecer${p.cityId ? ` · ${cityById.get(p.cityId)?.nome ?? ''}` : ''}`,
        kind: 'place',
        place: p,
      });
    }

    return results;
  }, [destinations, cityById, activities, allActivities, allPlaces, trip.id]);

  // Agrupar datas extras (caso haja atividades em datas fora do intervalo inicio..fim)
  const dayBuckets = useMemo(() => {
    const knownDates = new Set(dayOptions.map((d) => d.dateISO));
    const extraDates = Array.from(
      new Set(
        activities
          .map((a) => a.data)
          .filter((d): d is string => Boolean(d) && !knownDates.has(d!)),
      ),
    ).sort();

    const extraOptions = extraDates.map((dateISO, idx) => ({
      dayNumber: dayOptions.length + idx + 1,
      dateISO,
      shortLabel: dateISO,
      longDateLabel: formatLongDate(dateISO),
      cityId: undefined,
      cityName: undefined,
    }));

    return [...dayOptions, ...extraOptions];
  }, [dayOptions, activities]);

  const conflicts = useMemo(
    () =>
      detectItineraryConflicts({
        trip,
        activities,
        places: allPlaces,
        limiteDiaCargaH,
      }),
    [trip, activities, allPlaces, limiteDiaCargaH],
  );

  const undatedActivities = useMemo(
    () => activities.filter((a) => !a.data),
    [activities],
  );

  const handleIgnoreConflict = async (activityId: string | undefined, conflictId: string) => {
    if (!activityId) return;
    await ignoreActivityAlert(activityId, conflictId);
    toast.success('Alerta ignorado neste roteiro.');
  };

  const handleDeleteActivity = async (act: Activity) => {
    const removed = await deleteActivity(act.id);
    if (!removed) return;
    toast(`"${act.titulo}" removida do roteiro.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreActivity(removed);
        },
      },
    });
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importPlaceId) return;
    await importPlaceToItinerary(trip.id, importPlaceId, importDateChoice);
    toast.success('Lugar adicionado ao roteiro.');
    setImportModalOpen(false);
  };

  const openNewActivityForDay = (dateISO?: string, cityId?: string) => {
    setEditingActivity(null);
    setDefaultActivityDate(dateISO);
    setDefaultActivityCityId(cityId);
    setActivityModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho do Roteiro */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
            Roteiro dia a dia
          </h2>
          <p className="mt-0.5 max-w-3xl text-xs text-[var(--text-muted)]">
            Atividades, deslocamentos e hospedagens organizados por dia. Horários com &quot;~&quot;
            são aproximados (período do dia ou horário padrão de check-in/check-out). Não há
            otimização automática de rotas.
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            {counters.total} atividades · {counters.planned} planejadas · {counters.reserved}{' '}
            reservadas · <strong className="text-[var(--text-primary)]">{counters.done} realizadas</strong> ·{' '}
            {counters.notDone} não realizadas · {counters.cancelled} canceladas
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const ics = buildTripIcs(trip, activities, transportLegs, lodgings, cities);
              const slug = trip.nome
                .toLowerCase()
                .replace(/[^a-z0-9]+/gi, '-')
                .replace(/^-|-$/g, '');
              downloadTextFile(ics, `${slug || 'roteiro'}.ics`, 'text/calendar;charset=utf-8');
              toast.success('Calendário .ics do roteiro exportado.');
            }}
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar .ics
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setImportPlaceId(tripImportablePlaces[0]?.id ?? '');
              setImportDateChoice(dayBuckets[0]?.dateISO ?? 'sem_data');
              setImportModalOpen(true);
            }}
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Dos lugares marcados
          </Button>
          <Button size="sm" onClick={() => openNewActivityForDay(dayBuckets[0]?.dateISO)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nova atividade
          </Button>
        </div>
      </div>

      {/* Painel Sugestões de viagens anteriores (Regra 16) */}
      {previousTripSuggestions.length > 0 && (
        <Card className="border-[var(--primary)]/30 bg-[var(--bg-subtle)] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            <h3 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
              Sugestões de viagens anteriores ({previousTripSuggestions.length})
            </h3>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Itens marcados como &quot;Não realizada&quot; ou &quot;Quero conhecer&quot; em destinos
            desta viagem:
          </p>
          <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)]">
            {previousTripSuggestions.map((sug) => {
              const chosenDate =
                suggestionDateById[sug.id] ?? dayBuckets[0]?.dateISO ?? 'sem_data';
              return (
                <li
                  key={sug.id}
                  className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{sug.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{sug.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {dayBuckets.length > 0 && (
                      <select
                        aria-label={`Dia para ${sug.title}`}
                        value={chosenDate}
                        onChange={(e) =>
                          setSuggestionDateById((prev) => ({
                            ...prev,
                            [sug.id]: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-1 text-[11px]"
                      >
                        {dayBuckets.map((d) => (
                          <option key={d.dateISO} value={d.dateISO}>
                            {d.shortLabel}
                          </option>
                        ))}
                        <option value="sem_data">Ideias sem data</option>
                      </select>
                    )}
                    <Button
                      size="sm"
                      onClick={async () => {
                        await addSuggestionToItinerary(
                          trip.id,
                          sug.kind === 'activity'
                            ? { kind: 'activity', activity: sug.activity }
                            : { kind: 'place', place: sug.place },
                          chosenDate,
                        );
                        toast.success(`"${sug.title}" adicionada ao roteiro.`);
                      }}
                    >
                      Adicionar ao dia
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Blocos por dia */}
      {dayBuckets.length === 0 && undatedActivities.length === 0 ? (
        <EmptyState
          icon={<Plus className="h-5 w-5" />}
          title="Roteiro ainda vazio"
          description="Defina as datas da viagem (ou adicione atividades sem data) para começar a montar seu roteiro dia a dia."
          action={
            <Button onClick={() => openNewActivityForDay(undefined)}>
              <Plus className="h-4 w-4" />
              Adicionar primeira atividade
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {dayBuckets.map((day) => {
            const dayActivities = activities
              .filter((a) => a.data === day.dateISO)
              .sort((a, b) => {
                if (a.inicio && b.inicio) return a.inicio.localeCompare(b.inicio);
                if (a.inicio) return -1;
                if (b.inicio) return 1;
                return (a.ordem ?? 0) - (b.ordem ?? 0);
              });

            const departuresToday = transportLegs.filter(
              (l) => l.partidaISO.slice(0, 10) === day.dateISO,
            );
            const arrivalsToday = transportLegs.filter(
              (l) => l.chegadaISO.slice(0, 10) === day.dateISO,
            );
            const overnightFlights = departuresToday.filter(
              (l) => l.chegadaISO.slice(0, 10) > l.partidaISO.slice(0, 10),
            );

            const checkInsToday = lodgings.filter(
              (l) => l.situacao !== 'cancelada' && l.checkIn.slice(0, 10) === day.dateISO,
            );
            const checkOutsToday = lodgings.filter(
              (l) => l.situacao !== 'cancelada' && l.checkOut.slice(0, 10) === day.dateISO,
            );
            const sleepLodging = lodgings.find(
              (l) =>
                l.situacao !== 'cancelada' &&
                day.dateISO >= l.checkIn.slice(0, 10) &&
                day.dateISO < l.checkOut.slice(0, 10),
            );

            const hasAnyEntry =
              departuresToday.length > 0 ||
              arrivalsToday.length > 0 ||
              checkInsToday.length > 0 ||
              checkOutsToday.length > 0 ||
              dayActivities.length > 0;

            const dayOverloadAlerts = (conflicts.byDate.get(day.dateISO) ?? []).filter(
              (c) => c.kind === 'overloaded_day',
            );
            const nearbyPlaces = findNearbyPlaceSuggestions({
              dayActivities,
              tripActivities: activities,
              allPlaces,
              cities,
              radiusKm: raioSugestaoKm,
            });
            const nearbyOpen = openNearbyByDate[day.dateISO] ?? true;

            return (
              <Card key={day.dateISO} className="p-0 overflow-hidden">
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
                    onClick={() => openNewActivityForDay(day.dateISO, day.cityId)}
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
                      onClick={() => void handleIgnoreConflict(alert.activityId, alert.id)}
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
                            <Plane className="h-3.5 w-3.5 text-[var(--primary)]" />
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
                            <Plane className="h-3.5 w-3.5 text-[var(--primary)]" />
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
                              {act.duracaoMin
                                ? ` · ${formatDurationMinutes(act.duracaoMin)}`
                                : ''}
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
                                {act.deslocamento.minutos
                                  ? ` · ${act.deslocamento.minutos} min`
                                  : ''}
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

                            {(conflicts.byActivityId.get(act.id) ?? []).length > 0 && (
                              <div className="mt-1.5 space-y-1">
                                {(conflicts.byActivityId.get(act.id) ?? []).map((conflict) => (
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
                                      onClick={() =>
                                        void handleIgnoreConflict(act.id, conflict.id)
                                      }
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
                              onClick={() => {
                                setEditingActivity(act);
                                setDefaultActivityDate(act.data);
                                setDefaultActivityCityId(act.cityId);
                                setActivityModalOpen(true);
                              }}
                              aria-label={`Editar ${act.titulo}`}
                              className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteActivity(act)}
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
                      onClick={() =>
                        setOpenNearbyByDate((prev) => ({
                          ...prev,
                          [day.dateISO]: !nearbyOpen,
                        }))
                      }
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
                              onClick={async () => {
                                await importPlaceToItinerary(trip.id, sug.place.id, day.dateISO);
                                toast.success(`"${sug.place.nome}" adicionada ao dia.`);
                              }}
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
                {(sleepLodging || overnightFlights.length > 0) && (
                  <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-2.5 text-xs text-[var(--text-secondary)] space-y-1">
                    {overnightFlights.map((leg) => (
                      <p key={`transit-${leg.id}`}>
                        Noite em trânsito: {leg.companhia} {leg.numero} —{' '}
                        {leg.origem.iata ?? leg.origem.nome} → {leg.destino.iata ?? leg.destino.nome}
                      </p>
                    ))}
                    {sleepLodging && (
                      <p className="flex flex-wrap items-center gap-1.5">
                        <BedDouble className="h-3.5 w-3.5 text-[var(--primary)]" />
                        <span>
                          Dormir:{' '}
                          <strong className="text-[var(--text-primary)]">
                            {sleepLodging.nome}
                          </strong>
                        </span>
                        {typeof sleepLodging.lat === 'number' &&
                          typeof sleepLodging.lon === 'number' && (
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
          })}

          {/* Bloco Ideias sem data */}
          {undatedActivities.length > 0 && (
            <Card className="p-0 overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3">
                <div>
                  <SectionLabel>Backlog do roteiro</SectionLabel>
                  <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                    Ideias sem data ({undatedActivities.length})
                  </h3>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openNewActivityForDay(undefined)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Atividade
                </Button>
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {undatedActivities.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                  >
                    <div className="space-y-1">
                      <p className="font-semibold text-[var(--text-primary)]">{act.titulo}</p>
                      <p className="text-[var(--text-muted)]">
                        {PLACE_CATEGORY_LABELS[act.categoria]} ·{' '}
                        {PLACE_PRIORITY_LABELS[act.prioridade]}
                      </p>
                      {(conflicts.byActivityId.get(act.id) ?? []).map((conflict) => (
                        <div
                          key={conflict.id}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] text-[var(--text-primary)]"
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
                            onClick={() => void handleIgnoreConflict(act.id, conflict.id)}
                            className="font-medium text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            Ignorar este alerta
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={ACTIVITY_BADGE_VARIANT[act.situacao]}>
                        {ACTIVITY_STATUS_LABELS[act.situacao]}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingActivity(act);
                          setActivityModalOpen(true);
                        }}
                        aria-label={`Editar ${act.titulo}`}
                        className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Modal: Importar "Dos lugares marcados" */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-import-place-title"
        >
          <div className="atlas-card w-full max-w-md bg-[var(--bg-card-solid)] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 id="modal-import-place-title" className="font-serif text-lg font-semibold">
                Adicionar dos lugares marcados
              </h3>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                aria-label="Fechar"
                className="rounded p-1 text-[var(--text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {tripImportablePlaces.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Todos os pins vinculados a esta viagem já estão no roteiro (ou nenhum pin foi
                vinculado ainda no Explorar mapa).
              </p>
            ) : (
              <form onSubmit={(e) => void handleImportSubmit(e)} className="space-y-4">
                <label className="block">
                  <SectionLabel className="mb-1">Lugar marcado nesta viagem</SectionLabel>
                  <select
                    value={importPlaceId}
                    onChange={(e) => setImportPlaceId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  >
                    {tripImportablePlaces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <SectionLabel className="mb-1">Dia do roteiro</SectionLabel>
                  <select
                    value={importDateChoice}
                    onChange={(e) => setImportDateChoice(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  >
                    {dayBuckets.map((d) => (
                      <option key={d.dateISO} value={d.dateISO}>
                        {d.shortLabel}
                      </option>
                    ))}
                    <option value="sem_data">Ideias sem data</option>
                  </select>
                </label>

                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setImportModalOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit">Incluir no roteiro</Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ActivityFormModal
        open={activityModalOpen}
        tripId={trip.id}
        activity={editingActivity}
        defaultDate={defaultActivityDate}
        defaultCityId={defaultActivityCityId}
        cities={cities}
        dayOptions={dayBuckets}
        onClose={() => {
          setActivityModalOpen(false);
          setEditingActivity(null);
        }}
      />
    </div>
  );
}
