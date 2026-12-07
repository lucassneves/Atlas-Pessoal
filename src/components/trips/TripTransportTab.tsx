import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  Bus,
  Car,
  Navigation,
  Pencil,
  Plane,
  Plus,
  Route,
  Ship,
  Train,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BOOKING_STATUS_BADGE,
  BOOKING_STATUS_LABELS,
  TRANSPORT_TYPE_LABELS,
  deleteTransportLeg,
  restoreTransportLeg,
} from '@/db/bookingActions';
import { EmptyState } from '@/components/layout/EmptyState';
import { ActivityFormModal } from '@/components/trips/ActivityFormModal';
import { TransportLegModal } from '@/components/trips/TransportLegModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { Activity, City, TransportLeg, TransportType, Trip } from '@/types/models';
import {
  calculateFlightDurationMinutes,
  formatDurationMinutes,
  formatLongDate,
  formatMoney,
  formatShortDate,
} from '@/utils/format';
import type { TripDayOption } from '@/utils/tripDays';

interface TripTransportTabProps {
  trip: Trip;
  legs: TransportLeg[];
  activities: Activity[];
  cities: City[];
  dayOptions: TripDayOption[];
}

function getTransportIcon(tipo: TransportType) {
  switch (tipo) {
    case 'voo':
      return <Plane className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />;
    case 'onibus':
      return <Bus className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />;
    case 'trem':
      return <Train className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />;
    case 'carro':
      return <Car className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />;
    case 'barco':
      return <Ship className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />;
    default:
      return <Navigation className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />;
  }
}

function formatLegTimestamp(iso: string): string {
  const dt = DateTime.fromISO(iso);
  const datePart = formatShortDate(iso.slice(0, 10));
  if (!dt.isValid) return datePart;
  return `${datePart} ${dt.toFormat('HH:mm')}`;
}

export function TripTransportTab({
  trip,
  legs,
  activities,
  cities,
  dayOptions,
}: TripTransportTabProps) {
  const [legModalOpen, setLegModalOpen] = useState(false);
  const [editingLeg, setEditingLeg] = useState<TransportLeg | null>(null);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

  const { activeLegs, cancelledLegs } = useMemo(() => {
    const sorted = [...legs].sort((a, b) => a.partidaISO.localeCompare(b.partidaISO));
    return {
      activeLegs: sorted.filter((l) => l.situacao !== 'cancelada'),
      cancelledLegs: sorted.filter((l) => l.situacao === 'cancelada'),
    };
  }, [legs]);

  const displacements = useMemo(() => {
    const withMove = activities.filter(
      (a) => Boolean(a.deslocamento?.origem || a.deslocamento?.meio),
    );
    const modeCounts = new Map<string, number>();
    const grouped = new Map<string, Activity[]>();

    const sorted = [...withMove].sort((a, b) => {
      const dateCmp = (a.data || '9999-12-31').localeCompare(b.data || '9999-12-31');
      if (dateCmp !== 0) return dateCmp;
      if (a.inicio && b.inicio) return a.inicio.localeCompare(b.inicio);
      if (a.inicio) return -1;
      if (b.inicio) return 1;
      return (a.ordem ?? 0) - (b.ordem ?? 0);
    });

    for (const act of sorted) {
      const mode = act.deslocamento?.meio?.trim() || 'Outro';
      modeCounts.set(mode, (modeCounts.get(mode) ?? 0) + 1);

      const dateKey = act.data || '__sem_data__';
      const bucket = grouped.get(dateKey) ?? [];
      bucket.push(act);
      grouped.set(dateKey, bucket);
    }

    return {
      total: sorted.length,
      modeSummary: Array.from(modeCounts.entries()),
      groups: Array.from(grouped.entries()),
    };
  }, [activities]);

  const handleDeleteLeg = async (leg: TransportLeg) => {
    const snapshot = await deleteTransportLeg(leg.id);
    if (!snapshot) return;
    const label = `${leg.companhia} ${leg.numero}`.trim();
    toast(`Trecho "${label}" removido.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreTransportLeg(snapshot);
        },
      },
    });
  };

  const renderLegRow = (leg: TransportLeg) => {
    const duration = calculateFlightDurationMinutes(
      leg.partidaISO,
      leg.origem.tz,
      leg.chegadaISO,
      leg.destino.tz,
    );
    const title = `${leg.companhia}${leg.numero ? ` ${leg.numero}` : ''} — ${
      leg.origem.iata ? `${leg.origem.iata} — ` : ''
    }${leg.origem.nome} → ${leg.destino.iata ? `${leg.destino.iata} — ` : ''}${leg.destino.nome}`;

    const scaleSummary =
      leg.escalas && leg.escalas.length > 0
        ? `${leg.escalas.length} ${leg.escalas.length === 1 ? 'escala' : 'escalas'}: ${leg.escalas
            .map(
              (s) =>
                `${s.iata ? `${s.iata} — ` : ''}${s.nome}${
                  s.duracaoMin ? ` (${formatDurationMinutes(s.duracaoMin)})` : ''
                }`,
            )
            .join(', ')}`
        : 'direto';

    return (
      <div
        key={leg.id}
        className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 rounded-xl bg-[var(--bg-subtle)] p-2">
            {getTransportIcon(leg.tipo)}
          </div>
          <div className="space-y-1 text-xs min-w-0">
            <p className="font-semibold text-sm text-[var(--text-primary)]">{title}</p>
            <p className="text-[var(--text-secondary)]">
              {TRANSPORT_TYPE_LABELS[leg.tipo]} · {scaleSummary}
            </p>
            <p className="text-[var(--text-secondary)]">
              {formatLegTimestamp(leg.partidaISO)} ({leg.origem.tz}) →{' '}
              {formatLegTimestamp(leg.chegadaISO)} ({leg.destino.tz}) ·{' '}
              <strong className="text-[var(--text-primary)]">
                {formatDurationMinutes(duration)}
              </strong>
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[var(--text-muted)]">
              {leg.localizador && (
                <span>
                  Localizador <strong className="font-mono text-[var(--text-primary)]">{leg.localizador}</strong>
                </span>
              )}
              {leg.valor && (
                <span>
                  Valor:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatMoney(leg.valor.valor, leg.valor.moeda)}
                  </strong>
                </span>
              )}
            </div>
            {(leg.trasladoPartida || leg.trasladoChegada) && (
              <p className="text-[11px] text-[var(--text-muted)]">
                {leg.trasladoPartida ? `Traslado na partida: ${leg.trasladoPartida}` : ''}
                {leg.trasladoPartida && leg.trasladoChegada ? ' · ' : ''}
                {leg.trasladoChegada ? `Traslado na chegada: ${leg.trasladoChegada}` : ''}
              </p>
            )}
            {leg.observacoes && (
              <p className="text-[11px] text-[var(--text-muted)]">{leg.observacoes}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
          <Badge variant={BOOKING_STATUS_BADGE[leg.situacao]}>
            {BOOKING_STATUS_LABELS[leg.situacao]}
          </Badge>
          <button
            type="button"
            onClick={() => {
              setEditingLeg(leg);
              setLegModalOpen(true);
            }}
            aria-label={`Editar ${leg.companhia} ${leg.numero}`.trim()}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteLeg(leg)}
            aria-label={`Excluir ${leg.companhia} ${leg.numero}`.trim()}
            className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
            Transporte
          </h2>
          <p className="mt-0.5 max-w-3xl text-xs text-[var(--text-muted)]">
            Voos e trechos internos com horário e fuso de cada lado. Horários são sempre os locais,
            com os dois fusos; a duração é calculada automaticamente.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => {
            setEditingLeg(null);
            setLegModalOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Novo trecho
        </Button>
      </div>

      {legs.length === 0 ? (
        <EmptyState
          icon={<Plane className="h-5 w-5" />}
          title="Nenhum trecho cadastrado"
          description="Registre voos, ônibus, trens, barcos ou deslocamentos de carro com fusos e localizadores."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditingLeg(null);
                setLegModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Adicionar primeiro trecho
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {activeLegs.length > 0 && (
            <Card className="p-0 overflow-hidden">
              <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3">
                <h3 className="font-serif text-base font-semibold text-[var(--text-primary)]">
                  Reservados ({activeLegs.length})
                </h3>
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {activeLegs.map(renderLegRow)}
              </div>
            </Card>
          )}

          {cancelledLegs.length > 0 && (
            <Card className="p-0 overflow-hidden opacity-85">
              <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3">
                <h3 className="font-serif text-base font-semibold text-[var(--text-secondary)]">
                  Cancelados ({cancelledLegs.length})
                </h3>
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {cancelledLegs.map(renderLegRow)}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Deslocamentos no destino derivados do Roteiro */}
      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Deslocamentos no destino
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Como você vai de um lugar a outro em cada dia: vem do campo de deslocamento das
              atividades do roteiro (saindo de, meio de transporte e tempo). Para mudar, edite a
              atividade. Traslados do aeroporto até a hospedagem podem ser anotados direto no trecho
              em &quot;Traslado na partida&quot; e &quot;Traslado na chegada&quot;.
            </p>
          </div>
          <Link
            to={`/viagens/${trip.id}/roteiro`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
          >
            <Route className="h-3.5 w-3.5" aria-hidden="true" />
            Abrir o roteiro
          </Link>
        </div>

        {displacements.total === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Nenhum deslocamento local registrado nas atividades do roteiro ainda.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {displacements.modeSummary.map(([mode, count]) => (
                <Badge key={mode} variant="neutral">
                  {mode} {count}
                </Badge>
              ))}
            </div>

            <div className="space-y-4">
              {displacements.groups.map(([dateKey, items]) => (
                <div key={dateKey} className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {dateKey === '__sem_data__' ? 'Sem data definida' : formatLongDate(dateKey)}
                  </p>
                  <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                    {items.map((act) => {
                      const periodLabel = act.periodo
                        ? { manha: 'manhã', tarde: 'tarde', noite: 'noite' }[act.periodo]
                        : undefined;
                      const arriveLabel = act.inicio
                        ? `chegar às ${act.inicio}`
                        : periodLabel;

                      return (
                        <li
                          key={act.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--text-primary)]">
                              {act.deslocamento?.origem || 'Origem'} → {act.titulo}
                            </p>
                            <p className="text-[var(--text-muted)]">
                              {act.deslocamento?.meio}
                              {act.deslocamento?.minutos ? ` · ${act.deslocamento.minutos} min` : ''}
                              {arriveLabel ? ` · ${arriveLabel}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingActivity(act)}
                            aria-label={`Editar deslocamento de ${act.titulo}`}
                            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <TransportLegModal
        open={legModalOpen}
        tripId={trip.id}
        leg={editingLeg}
        tripInicio={trip.inicio}
        onClose={() => {
          setLegModalOpen(false);
          setEditingLeg(null);
        }}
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
