import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Briefcase, Plus, Search } from 'lucide-react';
import { db } from '@/db/database';
import { EmptyState } from '@/components/layout/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { TripFormModal } from '@/components/trips/TripFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import {
  TRIP_STATUS_META,
  calculateTripBasicSheet,
  formatCountdownLabel,
  formatMoney,
  formatPeriodRange,
} from '@/utils/format';
import { cn } from '@/utils/cn';

type FilterTab = 'ativas' | 'concluidas' | 'canceladas' | 'todas';

const ACTIVE_STATUSES = new Set(['ideia', 'planejamento', 'reservada', 'andamento']);

export function TripsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filter, setFilter] = useState<FilterTab>('todas');
  const [query, setQuery] = useState('');
  const [newModalOpen, setNewModalOpen] = useState(false);
  const modalOpen = newModalOpen || searchParams.get('nova') === '1';

  const handleCloseNewModal = () => {
    setNewModalOpen(false);
    if (searchParams.get('nova') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('nova');
      setSearchParams(next, { replace: true });
    }
  };

  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const destinations = useLiveQuery(() => db.tripDestinations.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);

  const cityNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cities) map.set(c.id, c.nome);
    return map;
  }, [cities]);

  const tabCounts = useMemo(
    () => ({
      ativas: trips.filter((t) => ACTIVE_STATUSES.has(t.status)).length,
      concluidas: trips.filter((t) => t.status === 'concluida').length,
      canceladas: trips.filter((t) => t.status === 'cancelada').length,
      todas: trips.length,
    }),
    [trips],
  );

  const filteredTrips = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return trips
      .filter((trip) => {
        if (filter === 'ativas' && !ACTIVE_STATUSES.has(trip.status)) return false;
        if (filter === 'concluidas' && trip.status !== 'concluida') return false;
        if (filter === 'canceladas' && trip.status !== 'cancelada') return false;

        if (!normalized) return true;
        const destNames = destinations
          .filter((d) => d.tripId === trip.id)
          .map((d) => cityNameById.get(d.cityId) ?? '')
          .join(' ');
        return (
          trip.nome.toLowerCase().includes(normalized) ||
          (trip.objetivos ?? '').toLowerCase().includes(normalized) ||
          destNames.toLowerCase().includes(normalized)
        );
      })
      .sort((a, b) => {
        if (a.inicio && b.inicio) return b.inicio.localeCompare(a.inicio);
        if (a.inicio) return -1;
        if (b.inicio) return 1;
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });
  }, [trips, destinations, cityNameById, filter, query]);

  const filterButtons: { key: FilterTab; label: string; count: number }[] = [
    { key: 'ativas', label: 'Ativas', count: tabCounts.ativas },
    { key: 'concluidas', label: 'Concluídas', count: tabCounts.concluidas },
    { key: 'canceladas', label: 'Canceladas', count: tabCounts.canceladas },
    { key: 'todas', label: 'Todas', count: tabCounts.todas },
  ];

  return (
    <div>
      <PageHeader
        title="Viagens"
        subtitle="Planejamentos em andamento, ideias futuras e histórico do que já foi vivido."
        action={
          <Button onClick={() => setNewModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova viagem
          </Button>
        }
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar viagens">
          {filterButtons.map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setFilter(btn.key)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer',
                filter === btn.key
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]',
              )}
            >
              {btn.label} ({btn.count})
            </button>
          ))}
        </div>

        <label className="relative block w-full sm:w-72">
          <span className="sr-only">Buscar viagem</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome ou destino..."
            className="w-full rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] py-2 pr-4 pl-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </label>
      </div>

      {filteredTrips.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-5 w-5" />}
          title="Nenhuma viagem encontrada"
          description="Tente alterar os filtros de status ou crie uma nova viagem."
          action={
            <Button onClick={() => setNewModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova viagem
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredTrips.map((trip) => {
            const destNames = destinations
              .filter((d) => d.tripId === trip.id)
              .sort((a, b) => a.ordem - b.ordem)
              .map((d) => cityNameById.get(d.cityId))
              .filter(Boolean);
            const sheet = calculateTripBasicSheet(trip, destinations);

            return (
              <Card
                key={trip.id}
                interactive
                onClick={() => navigate(`/viagens/${trip.id}/resumo`)}
                className="cursor-pointer flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={TRIP_STATUS_META[trip.status].badgeVariant}>
                      {TRIP_STATUS_META[trip.status].label}
                    </Badge>
                    <span className="text-xs text-[var(--text-muted)]">
                      {formatCountdownLabel(trip.inicio, trip.dataEmAberto)}
                    </span>
                  </div>

                  <h2 className="mt-2.5 font-serif text-xl font-semibold text-[var(--text-primary)]">
                    {trip.nome}
                  </h2>

                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {destNames.length > 0 ? destNames.join(' · ') : 'Destinos a definir'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                  <div>
                    <SectionLabel>Período</SectionLabel>
                    <p className="mt-0.5 text-[var(--text-secondary)]">
                      {formatPeriodRange(trip.inicio, trip.fim, trip.dataEmAberto)}
                    </p>
                  </div>
                  <div>
                    <SectionLabel>Orçamento</SectionLabel>
                    <p className="mt-0.5 text-[var(--text-secondary)]">
                      {trip.orcamento
                        ? formatMoney(trip.orcamento.valor, trip.orcamento.moeda)
                        : '—'}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Ficha básica</span>
                    <span className="font-semibold text-[var(--text-primary)]">{sheet.score}/4</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--primary)]"
                      style={{ width: `${(sheet.score / 4) * 100}%` }}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <TripFormModal
        open={modalOpen}
        onClose={handleCloseNewModal}
        onSaved={(created) => navigate(`/viagens/${created.id}/resumo`)}
      />
    </div>
  );
}
