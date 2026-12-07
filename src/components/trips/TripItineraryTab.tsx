import { useState } from 'react';
import { AlertTriangle, Calendar, MapPin, Pencil, Plus } from 'lucide-react';
import slugify from 'slugify';
import { toast } from 'sonner';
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
import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import { ActivityFormModal } from '@/components/trips/ActivityFormModal';
import { ACTIVITY_BADGE_VARIANT } from '@/components/trips/itinerary/constants';
import { DayCard } from '@/components/trips/itinerary/DayCard';
import { ImportPlaceModal } from '@/components/trips/itinerary/ImportPlaceModal';
import { SuggestionsPanel } from '@/components/trips/itinerary/SuggestionsPanel';
import {
  useItineraryModel,
  type PreviousTripSuggestion,
} from '@/components/trips/itinerary/useItineraryModel';
import { EmptyState } from '@/components/layout/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type {
  Activity,
  City,
  Lodging,
  Place,
  TransportLeg,
  Trip,
  TripDestination,
} from '@/types/models';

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

  const runUndoableDelete = useUndoableDelete();

  const {
    cityById,
    placeById,
    counters,
    tripImportablePlaces,
    previousTripSuggestions,
    dayBuckets,
    conflicts,
    undatedActivities,
  } = useItineraryModel({
    trip,
    activities,
    allActivities,
    allPlaces,
    cities,
    destinations,
    limiteDiaCargaH,
  });

  const handleIgnoreConflict = async (activityId: string | undefined, conflictId: string) => {
    if (!activityId) return;
    try {
      await ignoreActivityAlert(activityId, conflictId);
      toast.success('Alerta ignorado neste roteiro.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao ignorar alerta.');
    }
  };

  const handleDeleteActivity = async (act: Activity) => {
    await runUndoableDelete({
      remove: () => deleteActivity(act.id),
      restore: (removed) => restoreActivity(removed),
      deletedMessage: `"${act.titulo}" removida do roteiro.`,
      errorMessage: 'Erro ao remover atividade do roteiro.',
    });
  };

  const handleImportPlace = async (placeId: string, dateChoice: string) => {
    try {
      await importPlaceToItinerary(trip.id, placeId, dateChoice);
      toast.success('Lugar adicionado ao roteiro.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao adicionar lugar ao roteiro.');
    }
  };

  const handleAddSuggestion = async (sug: PreviousTripSuggestion, chosenDate: string) => {
    try {
      await addSuggestionToItinerary(
        trip.id,
        sug.kind === 'activity'
          ? { kind: 'activity', activity: sug.activity }
          : { kind: 'place', place: sug.place },
        chosenDate,
      );
      toast.success(`"${sug.title}" adicionada ao roteiro.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao adicionar sugestão ao roteiro.');
    }
  };

  const handleAddNearbyPlace = async (place: Place, dateISO: string) => {
    try {
      await importPlaceToItinerary(trip.id, place.id, dateISO);
      toast.success(`"${place.nome}" adicionada ao dia.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao adicionar lugar próximo.');
    }
  };

  const openNewActivityForDay = (dateISO?: string, cityId?: string) => {
    setEditingActivity(null);
    setDefaultActivityDate(dateISO);
    setDefaultActivityCityId(cityId);
    setActivityModalOpen(true);
  };

  const openEditActivity = (act: Activity) => {
    setEditingActivity(act);
    setDefaultActivityDate(act.data);
    setDefaultActivityCityId(act.cityId);
    setActivityModalOpen(true);
  };

  const handleExportIcs = () => {
    const ics = buildTripIcs(trip, activities, transportLegs, lodgings, cities);
    const slug = slugify(trip.nome, { lower: true, strict: true }) || 'roteiro';
    downloadTextFile(ics, `${slug}.ics`, 'text/calendar;charset=utf-8');
    toast.success('Calendário .ics do roteiro exportado.');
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
          <Button variant="secondary" size="sm" onClick={handleExportIcs}>
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar .ics
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setImportModalOpen(true)}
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

      {/* Painel Sugestões de viagens anteriores */}
      <SuggestionsPanel
        suggestions={previousTripSuggestions}
        dayBuckets={dayBuckets}
        onAddSuggestion={handleAddSuggestion}
      />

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
          {dayBuckets.map((day) => (
            <DayCard
              key={day.dateISO}
              day={day}
              tripActivities={activities}
              allPlaces={allPlaces}
              cities={cities}
              transportLegs={transportLegs}
              lodgings={lodgings}
              transitNights={trip.noitesEmTransito ?? []}
              cityById={cityById}
              placeById={placeById}
              conflicts={conflicts}
              raioSugestaoKm={raioSugestaoKm}
              onNewActivity={openNewActivityForDay}
              onEditActivity={openEditActivity}
              onDeleteActivity={handleDeleteActivity}
              onIgnoreConflict={handleIgnoreConflict}
              onAddNearbyPlace={handleAddNearbyPlace}
            />
          ))}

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
                        onClick={() => openEditActivity(act)}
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

      <ImportPlaceModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        tripImportablePlaces={tripImportablePlaces}
        dayBuckets={dayBuckets}
        onImport={handleImportPlace}
      />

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
