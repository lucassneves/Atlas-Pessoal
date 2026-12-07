import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Ticket } from 'lucide-react';
import {
  BOOKING_STATUS_BADGE,
  BOOKING_STATUS_LABELS,
  buildConsolidatedBookings,
  type ConsolidatedBookingRow,
} from '@/db/bookingActions';
import { EmptyState } from '@/components/layout/EmptyState';
import { ActivityFormModal } from '@/components/trips/ActivityFormModal';
import { LodgingFormModal } from '@/components/trips/LodgingFormModal';
import { TransportLegModal } from '@/components/trips/TransportLegModal';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type {
  Activity,
  City,
  ExchangeRateEntry,
  Lodging,
  TransportLeg,
  Trip,
} from '@/types/models';
import { cn } from '@/utils/cn';
import { formatMoney } from '@/utils/format';
import type { TripDayOption } from '@/utils/tripDays';

interface TripBookingsTabProps {
  trip: Trip;
  legs: TransportLeg[];
  lodgings: Lodging[];
  activities: Activity[];
  cities: City[];
  tripCityIds?: string[];
  dayOptions: TripDayOption[];
  rateCache?: Record<string, ExchangeRateEntry>;
}

type SourceFilter = 'todas' | 'transporte' | 'hospedagem' | 'roteiro';

export function TripBookingsTab({
  trip,
  legs,
  lodgings,
  activities,
  cities,
  tripCityIds = [],
  dayOptions,
  rateCache,
}: TripBookingsTabProps) {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('todas');
  const [editingLeg, setEditingLeg] = useState<TransportLeg | null>(null);
  const [editingLodging, setEditingLodging] = useState<Lodging | null>(null);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

  const { rows, totalActiveBRL } = useMemo(
    () => buildConsolidatedBookings({ legs, lodgings, activities, rateCache }),
    [legs, lodgings, activities, rateCache],
  );

  const filteredRows = useMemo(
    () =>
      sourceFilter === 'todas' ? rows : rows.filter((r) => r.sourceType === sourceFilter),
    [rows, sourceFilter],
  );

  const legById = useMemo(() => new Map(legs.map((l) => [l.id, l])), [legs]);
  const lodgingById = useMemo(() => new Map(lodgings.map((l) => [l.id, l])), [lodgings]);
  const activityById = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);

  const handleEditRow = (row: ConsolidatedBookingRow) => {
    if (row.sourceType === 'transporte') {
      setEditingLeg(legById.get(row.sourceId) ?? null);
    } else if (row.sourceType === 'hospedagem') {
      setEditingLodging(lodgingById.get(row.sourceId) ?? null);
    } else {
      setEditingActivity(activityById.get(row.sourceId) ?? null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">Reservas</h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Lista única montada a partir de Transporte, Hospedagem e Roteiro — nada é cadastrado duas
          vezes. Para mudar uma reserva, edite o item de origem.
        </p>
      </div>

      {/* Filtro rápido por origem */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar reservas por origem">
        {(
          [
            ['todas', `Todas (${rows.length})`],
            ['transporte', `Transporte (${rows.filter((r) => r.sourceType === 'transporte').length})`],
            ['hospedagem', `Hospedagem (${rows.filter((r) => r.sourceType === 'hospedagem').length})`],
            ['roteiro', `Roteiro (${rows.filter((r) => r.sourceType === 'roteiro').length})`],
          ] as Array<[SourceFilter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSourceFilter(key)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
              sourceFilter === key
                ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                : 'border-[var(--border-card)] bg-[var(--bg-card-solid)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {filteredRows.length === 0 ? (
        <EmptyState
          icon={<Ticket className="h-5 w-5" />}
          title="Nenhuma reserva listada"
          description="Cadastre trechos em Transporte, estadias em Hospedagem ou marque atividades do Roteiro como Reservada para vê-las consolidadas aqui."
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-4 py-3">Quando</th>
                  <th className="px-4 py-3">O quê</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3">Código</th>
                  <th className="px-4 py-3 text-right">Valor</th>
                  <th className="px-3 py-3 text-right">
                    <span className="sr-only">Editar</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredRows.map((row) => {
                  const [typePrefix, sourceName] = row.subtitle.split(' · ');
                  return (
                    <tr key={row.id} className="hover:bg-[var(--bg-subtle)]/60">
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <p className="font-medium text-[var(--text-primary)]">{row.dateLabel}</p>
                        {row.timeLabel && (
                          <p className="text-[11px] text-[var(--text-muted)]">{row.timeLabel}</p>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <p className="font-semibold text-[var(--text-primary)]">{row.title}</p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {typePrefix} ·{' '}
                          <Link
                            to={`/viagens/${trip.id}/${row.sourceType}`}
                            className="text-[var(--primary)] underline hover:opacity-80"
                          >
                            {sourceName}
                          </Link>
                        </p>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <Badge variant={BOOKING_STATUS_BADGE[row.situacao]}>
                          {BOOKING_STATUS_LABELS[row.situacao]}
                        </Badge>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        {row.codigo ? (
                          <span className="inline-block rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] border border-[var(--border-subtle)]">
                            {row.codigo}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap align-top">
                        {row.valor ? (
                          <div>
                            <p className="font-medium text-[var(--text-primary)]">
                              {formatMoney(row.valor.valor, row.valor.moeda)}
                            </p>
                            {row.valor.moeda !== 'BRL' && row.valorBRL !== undefined && (
                              <p className="text-[10px] text-[var(--text-muted)]">
                                ≈ {formatMoney(row.valorBRL, 'BRL')}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right align-top">
                        <button
                          type="button"
                          onClick={() => handleEditRow(row)}
                          aria-label={`Editar ${row.title}`}
                          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
            Soma das reservas ativas com valor:{' '}
            <strong className="text-[var(--text-primary)]">
              {formatMoney(totalActiveBRL, 'BRL')}
            </strong>{' '}
            — estimativa pela cotação do dia.
          </div>
        </Card>
      )}

      <TransportLegModal
        open={Boolean(editingLeg)}
        tripId={trip.id}
        leg={editingLeg}
        tripInicio={trip.inicio}
        onClose={() => setEditingLeg(null)}
      />

      <LodgingFormModal
        open={Boolean(editingLodging)}
        tripId={trip.id}
        lodging={editingLodging}
        tripInicio={trip.inicio}
        tripFim={trip.fim}
        cities={cities}
        tripCityIds={tripCityIds}
        onClose={() => setEditingLodging(null)}
      />

      <ActivityFormModal
        open={Boolean(editingActivity)}
        tripId={trip.id}
        activity={editingActivity}
        cities={cities}
        dayOptions={dayOptions}
        onClose={() => setEditingActivity(null)}
      />
    </div>
  );
}
