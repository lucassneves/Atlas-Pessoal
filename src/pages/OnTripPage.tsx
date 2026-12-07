import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  AlertCircle,
  BedDouble,
  Check,
  CheckCircle2,
  Compass,
  FileText,
  MapPin,
  Navigation,
  PhoneCall,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BOOKING_STATUS_BADGE,
  BOOKING_STATUS_LABELS,
  TRANSPORT_TYPE_LABELS,
} from '@/db/bookingActions';
import { setOnTripMode, toggleActivityDone } from '@/db/onTripActions';
import { ACTIVITY_STATUS_LABELS, PLACE_CATEGORY_LABELS } from '@/db/placeActivityActions';
import { useNow } from '@/hooks/useNow';
import { useOnTripData } from '@/hooks/useOnTripData';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/layout/EmptyState';
import { TransportTypeIcon } from '@/components/trips/TransportTypeIcon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Activity } from '@/types/models';
import {
  TRIP_STATUS_META,
  formatDurationMinutes,
  formatLongDate,
  formatPeriodRange,
} from '@/utils/format';
import { findNextUpcomingActivity } from '@/utils/onTripMode';
import { buildTripDayOptions } from '@/utils/tripDays';

const EMERGENCY_PATTERN = /emerg|embaixada|policia|hospital|sos/;

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function OnTripPage() {
  const { todayISO, nowHHmm } = useNow(60_000);
  const {
    trips,
    settings,
    cities,
    activeTrip,
    destinations,
    activities,
    transportLegs,
    lodgings,
    docs,
    tasks,
    practicalInfos,
    loading,
  } = useOnTripData(todayISO);

  const [selectedDayOverride, setSelectedDayOverride] = useState<string | null>(null);

  const cityById = useMemo(() => {
    const map = new Map<string, (typeof cities)[number]>();
    for (const c of cities) map.set(c.id, c);
    return map;
  }, [cities]);

  const tripDays = useMemo(
    () => (activeTrip ? buildTripDayOptions(activeTrip, destinations, cities) : []),
    [activeTrip, destinations, cities],
  );

  const effectiveDateISO = useMemo(() => {
    if (selectedDayOverride) return selectedDayOverride;
    if (!activeTrip) return todayISO;
    const hasToday =
      tripDays.some((d) => d.dateISO === todayISO) ||
      activities.some((a) => a.data === todayISO);
    if (hasToday) return todayISO;
    return tripDays[0]?.dateISO ?? todayISO;
  }, [selectedDayOverride, activeTrip, tripDays, activities, todayISO]);

  const tripActivities = activities;

  const dayActivities = useMemo(
    () =>
      tripActivities
        .filter((a) => a.data === effectiveDateISO)
        .sort((a, b) => {
          if (a.inicio && b.inicio) return a.inicio.localeCompare(b.inicio);
          if (a.inicio) return -1;
          if (b.inicio) return 1;
          return (a.ordem ?? 0) - (b.ordem ?? 0);
        }),
    [tripActivities, effectiveDateISO],
  );

  const nextActivity = useMemo(
    () => findNextUpcomingActivity(dayActivities, nowHHmm),
    [dayActivities, nowHHmm],
  );

  const dayLegs = useMemo(() => {
    if (!activeTrip) return [];
    return transportLegs.filter(
      (l) =>
        l.situacao !== 'cancelada' &&
        l.partidaISO.slice(0, 10) <= effectiveDateISO &&
        effectiveDateISO <= l.chegadaISO.slice(0, 10),
    );
  }, [transportLegs, activeTrip, effectiveDateISO]);

  const manualTransitToday = useMemo(() => {
    if (!activeTrip) return undefined;
    return activeTrip.noitesEmTransito?.find((n) => n.data === effectiveDateISO);
  }, [activeTrip, effectiveDateISO]);

  const activeLodgings = useMemo(() => {
    if (!activeTrip) return [];
    return lodgings.filter(
      (l) =>
        l.situacao !== 'cancelada' &&
        effectiveDateISO >= l.checkIn.slice(0, 10) &&
        effectiveDateISO <= l.checkOut.slice(0, 10),
    );
  }, [lodgings, activeTrip, effectiveDateISO]);

  const tripDocs = docs;

  const pendingTasks = useMemo(() => tasks.filter((t) => !t.feita), [tasks]);

  const tripPracticalInfos = practicalInfos;

  const emergencyInfos = useMemo(
    () =>
      tripPracticalInfos.filter((info) => {
        const cat = normalizeSearchText(info.categoria);
        const title = normalizeSearchText(info.titulo);
        return EMERGENCY_PATTERN.test(cat) || EMERGENCY_PATTERN.test(title);
      }),
    [tripPracticalInfos],
  );

  const handleModeChange = async (value: string) => {
    setSelectedDayOverride(null);
    try {
      await setOnTripMode(value);
      toast.success(
        value === 'off'
          ? 'Modo Em viagem desativado.'
          : value === 'auto'
            ? 'Modo Em viagem em detecção automática.'
            : 'Modo Em viagem ativado para a viagem selecionada.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar modo Em viagem.');
    }
  };

  const handleToggleActivityDone = async (act: Activity) => {
    try {
      const nextStatus = await toggleActivityDone(act);
      toast.success(
        nextStatus === 'realizada'
          ? `"${act.titulo}" marcada como realizada.`
          : `"${act.titulo}" retornou para planejada.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar atividade.');
    }
  };

  const currentMode = settings?.modoEmViagem ?? 'auto';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Painel offline de campo"
        title="Modo Em viagem"
        subtitle="Roteiro de hoje, próximo deslocamento, códigos de reserva, documentos e informações práticas de emergência sempre à mão."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="font-medium">Ativação:</span>
              <select
                aria-label="Modo Em viagem"
                value={currentMode}
                onChange={(e) => void handleModeChange(e.target.value)}
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="auto">Automático (por data da viagem)</option>
                <option value="off">Desativado</option>
                {trips
                  .filter((t) => t.status !== 'cancelada')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      Manual: {t.nome}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        }
      />

      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Carregando painel Em viagem…</p>
      ) : !activeTrip ? (
        <EmptyState
          icon={<Compass className="h-5 w-5" />}
          title={
            currentMode === 'off'
              ? 'Modo Em viagem desativado'
              : 'Nenhuma viagem em curso hoje'
          }
          description={
            currentMode === 'off'
              ? 'Reative a detecção automática ou escolha manualmente uma viagem no seletor acima.'
              : 'Quando a data de hoje estiver dentro do período de uma viagem (ou marcada como "Em andamento"), este painel abre automaticamente. Você também pode ativar manualmente uma viagem acima.'
          }
          action={
            trips.find((t) => t.status !== 'cancelada') ? (
              <Button
                onClick={() => {
                  const candidate =
                    trips.find((t) => t.status === 'andamento') ??
                    trips.find((t) => t.status === 'reservada') ??
                    trips.find((t) => t.status !== 'cancelada');
                  if (candidate) void handleModeChange(candidate.id);
                }}
              >
                Ativar para minha próxima viagem
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Cabeçalho da viagem ativa */}
          <Card className="border-[var(--primary)]/35 bg-[var(--bg-card-solid)]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={TRIP_STATUS_META[activeTrip.status].badgeVariant}>
                    {TRIP_STATUS_META[activeTrip.status].label}
                  </Badge>
                  <span className="text-xs font-medium text-[var(--primary)]">
                    {effectiveDateISO === todayISO
                      ? `Hoje · ${formatLongDate(effectiveDateISO)}`
                      : `Dia exibido · ${formatLongDate(effectiveDateISO)}`}
                  </span>
                </div>
                <h2 className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
                  {activeTrip.nome}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {formatPeriodRange(
                    activeTrip.inicio,
                    activeTrip.fim,
                    activeTrip.dataEmAberto,
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tripDays.length > 0 && (
                  <select
                    aria-label="Escolher dia da viagem"
                    value={effectiveDateISO}
                    onChange={(e) => setSelectedDayOverride(e.target.value)}
                    className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs"
                  >
                    {!tripDays.some((d) => d.dateISO === todayISO) && (
                      <option value={todayISO}>Hoje ({todayISO})</option>
                    )}
                    {tripDays.map((d) => (
                      <option key={d.dateISO} value={d.dateISO}>
                        Dia {d.dayNumber} · {d.shortLabel}
                      </option>
                    ))}
                  </select>
                )}
                <Link
                  to={`/viagens/${activeTrip.id}/roteiro`}
                  className="text-xs font-semibold text-[var(--primary)] hover:underline"
                >
                  Abrir roteiro completo →
                </Link>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Coluna esquerda: Hoje + Próximo deslocamento */}
            <div className="lg:col-span-7 space-y-5">
              {/* Destaque próximo passo */}
              {nextActivity && (
                <Card className="border-[var(--primary)]/40 bg-[var(--primary)]/8 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <SectionLabel className="text-[var(--primary)]">
                      Próxima atividade
                    </SectionLabel>
                    <Badge variant="planning">
                      {nextActivity.inicio || 'Horário flexível'}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                        {nextActivity.titulo}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {PLACE_CATEGORY_LABELS[nextActivity.categoria]}
                        {nextActivity.cityId
                          ? ` · ${cityById.get(nextActivity.cityId)?.nome ?? ''}`
                          : ''}
                        {nextActivity.duracaoMin
                          ? ` · ${formatDurationMinutes(nextActivity.duracaoMin)}`
                          : ''}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => void handleToggleActivityDone(nextActivity)}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Marcar realizada
                    </Button>
                  </div>

                  {nextActivity.deslocamento && (
                    <div className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-xs">
                      <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                        <Navigation className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                        Próximo deslocamento: {nextActivity.deslocamento.origem} → aqui
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Meio: {nextActivity.deslocamento.meio}
                        {nextActivity.deslocamento.minutos
                          ? ` · Tempo estimado: ${nextActivity.deslocamento.minutos} min`
                          : ''}
                      </p>
                    </div>
                  )}
                </Card>
              )}

              {/* Agenda do dia */}
              <Card className="p-0 overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3">
                  <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                    Programação do dia ({dayActivities.length})
                  </h3>
                  {effectiveDateISO !== todayISO && (
                    <button
                      type="button"
                      onClick={() => setSelectedDayOverride(todayISO)}
                      className="text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      Ir para hoje
                    </button>
                  )}
                </div>

                {dayActivities.length === 0 ? (
                  <p className="px-5 py-5 text-xs text-[var(--text-muted)]">
                    Nenhuma atividade programada para {formatLongDate(effectiveDateISO)}.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {dayActivities.map((act) => {
                      const isDone = act.situacao === 'realizada';
                      return (
                        <li
                          key={act.id}
                          className="flex items-start justify-between gap-3 px-5 py-3 text-xs"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="w-12 shrink-0 font-semibold text-[var(--text-secondary)]">
                              {act.inicio || 'Flexível'}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <p
                                className={
                                  isDone
                                    ? 'font-semibold text-[var(--text-muted)] line-through'
                                    : 'font-semibold text-[var(--text-primary)]'
                                }
                              >
                                {act.titulo}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)]">
                                {ACTIVITY_STATUS_LABELS[act.situacao]}
                                {act.deslocamento
                                  ? ` · ${act.deslocamento.meio} (${act.deslocamento.origem})`
                                  : ''}
                              </p>
                              {act.placeId && (
                                <Link
                                  to={`/explorar?placeId=${act.placeId}`}
                                  className="inline-flex items-center gap-1 text-[11px] text-[var(--primary)] hover:underline"
                                >
                                  <MapPin className="h-3 w-3" aria-hidden="true" />
                                  Abrir no mapa
                                </Link>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleToggleActivityDone(act)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <CheckCircle2
                              className={
                                isDone
                                  ? 'h-3.5 w-3.5 text-[var(--primary)]'
                                  : 'h-3.5 w-3.5 text-[var(--text-muted)]'
                              }
                            />
                            {isDone ? 'Feita' : 'Concluir'}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>

            {/* Coluna direita: Reservas de hoje, Documentos, Emergência offline */}
            <div className="lg:col-span-5 space-y-5">
              <Card className="space-y-3">
                <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                  Reservas e códigos de hoje
                </h3>

                {dayLegs.length === 0 && activeLodgings.length === 0 && !manualTransitToday ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    Nenhum transporte ou hospedagem registrado para esta data.
                  </p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {dayLegs.map((leg) => (
                      <div
                        key={leg.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <TransportTypeIcon
                              tipo={leg.tipo}
                              className="h-3.5 w-3.5 text-[var(--primary)]"
                            />
                            {leg.companhia} {leg.numero}
                          </span>
                          <Badge variant={BOOKING_STATUS_BADGE[leg.situacao]}>
                            {BOOKING_STATUS_LABELS[leg.situacao]}
                          </Badge>
                        </div>
                        <p className="text-[var(--text-secondary)]">
                          {leg.origem.iata ?? leg.origem.nome} (
                          {DateTime.fromISO(leg.partidaISO).toFormat('HH:mm')}) →{' '}
                          {leg.destino.iata ?? leg.destino.nome} (
                          {DateTime.fromISO(leg.chegadaISO).toFormat('HH:mm')})
                        </p>
                        {leg.localizador && (
                          <p className="font-mono text-[11px] font-semibold text-[var(--primary)]">
                            Localizador: {leg.localizador}
                          </p>
                        )}
                      </div>
                    ))}

                    {activeLodgings.map((lodg) => (
                      <div
                        key={lodg.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <BedDouble
                              className="h-3.5 w-3.5 text-[var(--primary)]"
                              aria-hidden="true"
                            />
                            {lodg.nome}
                          </span>
                          <Badge variant={BOOKING_STATUS_BADGE[lodg.situacao]}>
                            {BOOKING_STATUS_LABELS[lodg.situacao]}
                          </Badge>
                        </div>
                        {lodg.endereco && (
                          <p className="text-[var(--text-muted)]">{lodg.endereco}</p>
                        )}
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Check-in {lodg.checkIn.slice(0, 10)} · Check-out{' '}
                          {lodg.checkOut.slice(0, 10)}
                        </p>
                        {lodg.codigo && (
                          <p className="font-mono text-[11px] font-semibold text-[var(--primary)]">
                            Código reserva: {lodg.codigo}
                          </p>
                        )}
                      </div>
                    ))}
                    {manualTransitToday && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <TransportTypeIcon
                              tipo={manualTransitToday.meio}
                              className="h-3.5 w-3.5 text-[var(--primary)]"
                            />
                            Noite em trânsito ({TRANSPORT_TYPE_LABELS[manualTransitToday.meio]})
                          </span>
                          <Badge variant="planning">Em trânsito</Badge>
                        </div>
                        {manualTransitToday.nota && (
                          <p className="text-[var(--text-secondary)]">{manualTransitToday.nota}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </Card>

              <Card className="space-y-3 border-amber-500/35">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                    Emergência e informações práticas (offline)
                  </h3>
                </div>

                {tripPracticalInfos.length === 0 ? (
                  <div className="space-y-2 text-xs text-[var(--text-muted)]">
                    <p>Nenhuma informação prática salva ainda para esta viagem.</p>
                    <Link
                      to={`/viagens/${activeTrip.id}/informacoes`}
                      className="inline-block font-semibold text-[var(--primary)] hover:underline"
                    >
                      Adicionar telefones de emergência e notas →
                    </Link>
                  </div>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {(emergencyInfos.length > 0 ? emergencyInfos : tripPracticalInfos).map(
                      (info) => (
                        <li
                          key={info.id}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                              <PhoneCall
                                className="h-3.5 w-3.5 text-[var(--primary)]"
                                aria-hidden="true"
                              />
                              {info.titulo}
                            </span>
                            <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                              {info.categoria}
                            </span>
                          </div>
                          <p className="whitespace-pre-line text-[var(--text-secondary)]">
                            {info.conteudo}
                          </p>
                        </li>
                      ),
                    )}
                    {emergencyInfos.length > 0 &&
                      tripPracticalInfos.length > emergencyInfos.length && (
                        <li>
                          <Link
                            to={`/viagens/${activeTrip.id}/informacoes`}
                            className="inline-block text-[11px] font-medium text-[var(--primary)] hover:underline"
                          >
                            Ver todas as {tripPracticalInfos.length} informações práticas →
                          </Link>
                        </li>
                      )}
                  </ul>
                )}
              </Card>

              <Card className="space-y-2.5">
                <h3 className="font-serif text-base font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                  Documentos e pendências ({tripDocs.length} docs · {pendingTasks.length} tarefas)
                </h3>
                <ul className="space-y-1.5 text-xs">
                  {tripDocs.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5"
                    >
                      <span className="font-medium text-[var(--text-primary)] truncate">
                        {doc.descricao}
                      </span>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                        {doc.ondeGuardado || doc.situacao}
                      </span>
                    </li>
                  ))}
                  {pendingTasks.slice(0, 4).map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center gap-2 text-[var(--text-secondary)]"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                      <span className="truncate">{task.titulo}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
