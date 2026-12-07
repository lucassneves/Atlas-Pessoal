import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { DateTime } from 'luxon';
import { Route } from 'lucide-react';
import { db } from '@/db/database';
import { EmptyState } from '@/components/layout/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { TRIP_STATUS_META, formatPeriodWithoutDuration } from '@/utils/format';

export function ItinerariesPage() {
  const navigate = useNavigate();

  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const activities = useLiveQuery(() => db.activities.toArray(), [], []);
  const legs = useLiveQuery(() => db.transportLegs.toArray(), [], []);
  const lodgings = useLiveQuery(() => db.lodgings.toArray(), [], []);

  const orderedTrips = useMemo(() => {
    return [...trips].sort((a, b) => {
      if (a.inicio && b.inicio) return b.inicio.localeCompare(a.inicio);
      if (a.inicio) return -1;
      if (b.inicio) return 1;
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
  }, [trips]);

  return (
    <div>
      <PageHeader
        title="Roteiros"
        subtitle="A sequência dia a dia de cada viagem: atividades, deslocamentos e hospedagens."
      />

      {orderedTrips.length === 0 ? (
        <EmptyState
          icon={<Route className="h-5 w-5" />}
          title="Nenhum roteiro disponível"
          description="Crie uma viagem primeiro para organizar o roteiro dia a dia."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {orderedTrips.map((trip) => {
            const totalDays =
              trip.inicio && trip.fim
                ? Math.max(
                    1,
                    Math.round(
                      DateTime.fromISO(trip.fim).diff(DateTime.fromISO(trip.inicio), 'days').days,
                    ) + 1,
                  )
                : null;
            const actCount = activities.filter((a) => a.tripId === trip.id).length;
            const legCount = legs.filter((l) => l.tripId === trip.id).length;
            const lodgCount = lodgings.filter((l) => l.tripId === trip.id).length;

            return (
              <Card
                key={trip.id}
                interactive
                onClick={() => navigate(`/viagens/${trip.id}/roteiro`)}
                className="cursor-pointer flex flex-col justify-between gap-4"
              >
                <div>
                  <Badge variant={TRIP_STATUS_META[trip.status].badgeVariant}>
                    {TRIP_STATUS_META[trip.status].label}
                  </Badge>
                  <h2 className="mt-2.5 font-serif text-lg font-semibold text-[var(--text-primary)]">
                    {trip.nome}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {formatPeriodWithoutDuration(trip.inicio, trip.fim, trip.dataEmAberto)}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3">
                  <div>
                    <SectionLabel>Dias</SectionLabel>
                    <p className="mt-0.5 font-serif text-base font-semibold">
                      {totalDays ?? '—'}
                    </p>
                  </div>
                  <div>
                    <SectionLabel>Atividades</SectionLabel>
                    <p className="mt-0.5 font-serif text-base font-semibold">{actCount}</p>
                  </div>
                  <div>
                    <SectionLabel>Trechos</SectionLabel>
                    <p className="mt-0.5 font-serif text-base font-semibold">{legCount}</p>
                  </div>
                  <div>
                    <SectionLabel>Hospedagens</SectionLabel>
                    <p className="mt-0.5 font-serif text-base font-semibold">{lodgCount}</p>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
