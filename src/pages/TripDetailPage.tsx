import { useMemo, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Compass, Globe, MapPin, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { updateCountryStatus } from '@/db/atlasActions';
import { db } from '@/db/database';
import { deleteTrip, updateTripStatus } from '@/db/tripActions';
import { EmptyState } from '@/components/layout/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { TripBookingsTab } from '@/components/trips/TripBookingsTab';
import { TripChecklistTab } from '@/components/trips/TripChecklistTab';
import { TripDestinationsTab } from '@/components/trips/TripDestinationsTab';
import { TripDiaryTab } from '@/components/trips/TripDiaryTab';
import { TripDocumentsTab } from '@/components/trips/TripDocumentsTab';
import { TripFinanceTab } from '@/components/trips/TripFinanceTab';
import { TripFormModal } from '@/components/trips/TripFormModal';
import { TripItineraryTab } from '@/components/trips/TripItineraryTab';
import { TripLodgingTab } from '@/components/trips/TripLodgingTab';
import { TripNotesTab } from '@/components/trips/TripNotesTab';
import { TripPlacesTab } from '@/components/trips/TripPlacesTab';
import { TripPracticalInfoTab } from '@/components/trips/TripPracticalInfoTab';
import { TripSummaryTab } from '@/components/trips/TripSummaryTab';
import { TripTransportTab } from '@/components/trips/TripTransportTab';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { Country, TripStatus } from '@/types/models';
import { cn } from '@/utils/cn';
import {
  TRIP_STATUS_META,
  formatCountdownLabel,
  formatPeriodWithNights,
} from '@/utils/format';
import { computePendingAlerts } from '@/utils/pendingAlerts';
import { buildTripDayOptions } from '@/utils/tripDays';

const TRIP_TABS = [
  { slug: 'resumo', label: 'Resumo' },
  { slug: 'destinos', label: 'Destinos' },
  { slug: 'lugares', label: 'Lugares no mapa' },
  { slug: 'roteiro', label: 'Roteiro' },
  { slug: 'transporte', label: 'Transporte' },
  { slug: 'hospedagem', label: 'Hospedagem' },
  { slug: 'reservas', label: 'Reservas' },
  { slug: 'documentos', label: 'Documentos' },
  { slug: 'checklist', label: 'Checklist e mala' },
  { slug: 'informacoes', label: 'Informações práticas' },
  { slug: 'financeiro', label: 'Financeiro' },
  { slug: 'diario', label: 'Diário' },
  { slug: 'observacoes', label: 'Observações' },
] as const;

const STATUS_OPTIONS: TripStatus[] = [
  'ideia',
  'planejamento',
  'reservada',
  'andamento',
  'concluida',
  'cancelada',
];

export function TripDetailPage() {
  const navigate = useNavigate();
  const { id = '', aba = 'resumo' } = useParams();

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [suggestedCountries, setSuggestedCountries] = useState<Country[]>([]);

  const trip = useLiveQuery(() => db.trips.get(id), [id]);
  const allTrips = useLiveQuery(() => db.trips.toArray(), [], []);
  const settings = useLiveQuery(() => db.settings.get('singleton'));
  const countries = useLiveQuery(() => db.countries.orderBy('nome').toArray(), [], []);
  const subdivisions = useLiveQuery(() => db.subdivisions.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);
  const allDestinations = useLiveQuery(() => db.tripDestinations.toArray(), [], []);
  const destinations = useLiveQuery(
    () => db.tripDestinations.where('tripId').equals(id).sortBy('ordem'),
    [id],
    [],
  );
  const legs = useLiveQuery(() => db.transportLegs.where('tripId').equals(id).toArray(), [id], []);
  const lodgings = useLiveQuery(() => db.lodgings.where('tripId').equals(id).toArray(), [id], []);
  const allActivities = useLiveQuery(() => db.activities.toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.where('tripId').equals(id).toArray(), [id], []);
  const allPlaces = useLiveQuery(() => db.places.toArray(), [], []);
  const places = useLiveQuery(() => db.places.where('tripId').equals(id).toArray(), [id], []);
  const allDocs = useLiveQuery(() => db.travelDocs.toArray(), [], []);
  const docs = useMemo(
    () => allDocs.filter((d) => d.tripId === id),
    [allDocs, id],
  );
  const allTasks = useLiveQuery(() => db.tasks.toArray(), [], []);
  const tasks = useMemo(
    () => allTasks.filter((t) => t.tripId === id),
    [allTasks, id],
  );
  const allPackingItems = useLiveQuery(() => db.packingItems.toArray(), [], []);
  const packingItems = useMemo(
    () => allPackingItems.filter((p) => p.tripId === id),
    [allPackingItems, id],
  );
  const practicalInfos = useLiveQuery(
    () => db.practicalInfos.where('tripId').equals(id).toArray(),
    [id],
    [],
  );
  const budgetLines = useLiveQuery(
    () => db.budgetLines.where('tripId').equals(id).toArray(),
    [id],
    [],
  );
  const memories = useLiveQuery(
    () => db.memories.where('tripId').equals(id).toArray(),
    [id],
    [],
  );
  const expenses = useLiveQuery(() => db.expenses.where('tripId').equals(id).toArray(), [id], []);

  const counts = useMemo(
    () => ({
      places: places.length,
      activities: activities.length,
      legs: legs.length,
      lodgings: lodgings.length,
      docs: docs.length,
      tasksPending: tasks.filter((t) => !t.feita).length,
      tasksTotal: tasks.length,
      packingDone: packingItems.filter((p) => p.ok).length,
      packingTotal: packingItems.length,
      practicalInfos: practicalInfos.length,
      expenses: expenses.length,
    }),
    [places, activities, legs, lodgings, docs, tasks, packingItems, practicalInfos, expenses],
  );

  const tripPendingAlerts = useMemo(() => {
    if (!trip) return [];
    return computePendingAlerts({
      trips: [trip],
      destinations,
      cities,
      countries,
      docs: allDocs,
      tasks,
      transportLegs: legs,
      lodgings,
    }).filter((a) => !a.tripId || a.tripId === trip.id);
  }, [trip, destinations, cities, countries, allDocs, tasks, legs, lodgings]);

  const tripCityIds = useMemo(() => destinations.map((d) => d.cityId), [destinations]);

  const dayOptions = useMemo(
    () => (trip ? buildTripDayOptions(trip, destinations, cities) : []),
    [trip, destinations, cities],
  );

  if (trip === undefined) {
    return <p className="text-sm text-[var(--text-muted)]">Carregando viagem...</p>;
  }

  if (!trip) {
    return (
      <EmptyState
        icon={<Compass className="h-5 w-5" />}
        title="Viagem não encontrada"
        description="Não localizamos essa viagem no banco de dados local."
        action={
          <Link to="/viagens" className="text-sm font-medium text-[var(--primary)] hover:underline">
            Voltar para Viagens
          </Link>
        }
      />
    );
  }

  const handleStatusChange = async (nextStatus: TripStatus) => {
    const { unvisitedCountries } = await updateTripStatus(trip.id, nextStatus);
    toast.success(`Status alterado para "${TRIP_STATUS_META[nextStatus].label}".`);
    if (nextStatus === 'concluida' && unvisitedCountries.length > 0) {
      setSuggestedCountries(unvisitedCountries);
    } else {
      setSuggestedCountries([]);
    }
  };

  const handleMarkCountryVisited = async (country: Country) => {
    const res = await updateCountryStatus(country.iso2, 'visitado');
    setSuggestedCountries((prev) => prev.filter((c) => c.iso2 !== country.iso2));
    if (res) {
      toast(`${country.nome}: marcado como visitado.`, {
        duration: 8000,
        action: {
          label: 'Desfazer',
          onClick: () => {
            void updateCountryStatus(country.iso2, res.previousStatus);
          },
        },
      });
    }
  };

  const handleDeleteTrip = async () => {
    const tripName = trip.nome;
    await deleteTrip(trip.id);
    toast.success(`Viagem "${tripName}" excluída.`);
    navigate('/viagens', { replace: true });
  };

  return (
    <div>
      <div className="mb-3">
        <Link
          to="/viagens"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Viagens
        </Link>
      </div>

      <PageHeader
        title={trip.nome}
        subtitle={`${formatPeriodWithNights(
          trip.inicio,
          trip.fim,
          trip.dataEmAberto,
        )} · ${formatCountdownLabel(trip.inicio, trip.dataEmAberto)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Status da viagem"
              value={trip.status}
              onChange={(e) => void handleStatusChange(e.target.value as TripStatus)}
              className="rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {TRIP_STATUS_META[s].label}
                </option>
              ))}
            </select>

            <Button variant="secondary" size="sm" onClick={() => setEditModalOpen(true)}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Editar
            </Button>

            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              aria-label="Excluir viagem"
              title="Excluir viagem"
              className="rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] p-2 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {/* Confirmação explícita ao excluir viagem */}
      {confirmDeleteOpen && (
        <Card className="mb-5 border-[var(--chip-alert-fg)]/30 bg-[var(--chip-alert-bg)]/45 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[var(--text-primary)]">
              Excluir <strong>{trip.nome}</strong>? Destinos, atividades e reservas da viagem serão
              removidos (cidades e lugares salvos permanecem no seu atlas).
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setConfirmDeleteOpen(false)}>
                Cancelar
              </Button>
              <Button variant="danger" size="sm" onClick={() => void handleDeleteTrip()}>
                Confirmar exclusão
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Sugestão explícita ao concluir viagem (Regra 1: nunca marca país automaticamente) */}
      {suggestedCountries.length > 0 && (
        <Card className="mb-5 border-[var(--primary)]/35 bg-[var(--bg-subtle)] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-medium text-[var(--text-primary)]">
                  Você concluiu uma viagem para{' '}
                  {suggestedCountries.map((c) => c.nome).join(', ')}. Deseja marcar no seu atlas?
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  O atlas só muda quando você confirma.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {suggestedCountries.map((country) => (
                <Button
                  key={country.iso2}
                  size="sm"
                  onClick={() => void handleMarkCountryVisited(country)}
                >
                  Marcar {country.nome} como visitado
                </Button>
              ))}
              <Button variant="ghost" size="sm" onClick={() => setSuggestedCountries([])}>
                Agora não
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Abas da viagem */}
      <nav
        aria-label="Seções da viagem"
        className="mb-6 flex gap-1 overflow-x-auto border-b border-[var(--border-card)] pb-1"
      >
        {TRIP_TABS.map((tab) => (
          <NavLink
            key={tab.slug}
            to={`/viagens/${trip.id}/${tab.slug}`}
            className={({ isActive }) =>
              cn(
                'whitespace-nowrap rounded-t-lg px-3 py-2 text-xs font-medium transition-colors',
                isActive || aba === tab.slug
                  ? 'border-b-2 border-[var(--primary)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      {aba === 'resumo' && (
        <TripSummaryTab
          trip={trip}
          destinations={destinations}
          cities={cities}
          countries={countries}
          subdivisions={subdivisions}
          settings={settings}
          counts={counts}
          pendingAlerts={tripPendingAlerts}
        />
      )}

      {aba === 'destinos' && (
        <TripDestinationsTab
          tripId={trip.id}
          destinations={destinations}
          cities={cities}
          countries={countries}
        />
      )}

      {aba === 'lugares' && (
        <TripPlacesTab
          trip={trip}
          places={places}
          activities={activities}
          cities={cities}
          countries={countries}
          trips={allTrips}
          destinations={allDestinations}
        />
      )}

      {aba === 'roteiro' && (
        <TripItineraryTab
          trip={trip}
          activities={activities}
          allActivities={allActivities}
          allPlaces={allPlaces}
          cities={cities}
          destinations={destinations}
          transportLegs={legs}
          lodgings={lodgings}
          limiteDiaCargaH={settings?.limiteDiaCargaH ?? 10}
          raioSugestaoKm={settings?.raioSugestaoKm ?? 3}
        />
      )}

      {aba === 'observacoes' && <TripNotesTab tripId={trip.id} initialNotes={trip.notas} />}

      {aba === 'transporte' && (
        <TripTransportTab
          trip={trip}
          legs={legs}
          activities={activities}
          cities={cities}
          dayOptions={dayOptions}
        />
      )}

      {aba === 'hospedagem' && (
        <TripLodgingTab
          trip={trip}
          lodgings={lodgings}
          cities={cities}
          tripCityIds={tripCityIds}
        />
      )}

      {aba === 'reservas' && (
        <TripBookingsTab
          trip={trip}
          legs={legs}
          lodgings={lodgings}
          activities={activities}
          cities={cities}
          tripCityIds={tripCityIds}
          dayOptions={dayOptions}
          rateCache={settings?.rateCache}
        />
      )}

      {aba === 'documentos' && (
        <TripDocumentsTab
          trip={trip}
          trips={allTrips}
          destinations={destinations}
          cities={cities}
          countries={countries}
          allDocs={allDocs}
        />
      )}

      {aba === 'checklist' && (
        <TripChecklistTab
          trip={trip}
          trips={allTrips}
          tasks={tasks}
          allTasks={allTasks}
          packingItems={packingItems}
          allPackingItems={allPackingItems}
        />
      )}

      {aba === 'informacoes' && (
        <TripPracticalInfoTab
          trip={trip}
          infos={practicalInfos}
          destinations={destinations}
          cities={cities}
          countries={countries}
        />
      )}

      {aba === 'financeiro' && (
        <TripFinanceTab
          trip={trip}
          trips={allTrips}
          expenses={expenses}
          budgetLines={budgetLines}
          cities={cities}
          tripCityIds={tripCityIds}
          settings={settings}
        />
      )}

      {aba === 'diario' && (
        <TripDiaryTab
          trip={trip}
          trips={allTrips}
          destinations={destinations}
          cities={cities}
          countries={countries}
          places={places}
          activities={activities}
          memories={memories}
          expenses={expenses}
          budgetLines={budgetLines}
          settings={settings}
        />
      )}

      {aba !== 'resumo' &&
        aba !== 'destinos' &&
        aba !== 'lugares' &&
        aba !== 'roteiro' &&
        aba !== 'transporte' &&
        aba !== 'hospedagem' &&
        aba !== 'reservas' &&
        aba !== 'documentos' &&
        aba !== 'checklist' &&
        aba !== 'informacoes' &&
        aba !== 'financeiro' &&
        aba !== 'diario' &&
        aba !== 'observacoes' && (
          <EmptyState
            icon={<MapPin className="h-5 w-5" />}
            title={`Aba "${TRIP_TABS.find((t) => t.slug === aba)?.label ?? aba}" preparada`}
            description={`A estrutura de dados no IndexedDB já está pronta (${destinations.length} destinos, ${places.length} lugares, ${activities.length} atividades, ${lodgings.length} hospedagens e ${expenses.length} despesas para esta viagem). Os fluxos interativos serão entregues nas próximas fases.`}
          />
        )}

      <TripFormModal
        open={editModalOpen}
        trip={trip}
        onClose={() => setEditModalOpen(false)}
      />
    </div>
  );
}
