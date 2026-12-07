import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BookOpen,
  Briefcase,
  Check,
  CheckSquare,
  Compass,
  Globe,
  Plus,
  Route,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { DEFAULT_HOME, TOTAL_SOVEREIGN_COUNTRIES } from '@/data/geoCatalog';
import { db } from '@/db/database';
import { isBackupReminderDue } from '@/services/backupService';
import { WorldAtlasMap } from '@/components/atlas/WorldAtlasMap';
import { CelestialDivider } from '@/components/layout/CelestialDivider';
import { PageHeader } from '@/components/layout/PageHeader';
import { TripFormModal } from '@/components/trips/TripFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { cn } from '@/utils/cn';
import {
  TRIP_STATUS_META,
  calculateTripBasicSheet,
  daysUntil,
  formatCountdownLabel,
  formatLongDate,
  formatMoney,
  formatPeriodRange,
} from '@/utils/format';
import { resolveActiveOnTrip } from '@/utils/onTripMode';
import { computePendingAlerts } from '@/utils/pendingAlerts';
import { computeTravelStats } from '@/utils/travelStats';

const ACTIVE_TRIP_STATUSES = new Set(['ideia', 'planejamento', 'reservada', 'andamento']);

export function OverviewPage() {
  const navigate = useNavigate();
  const [newTripOpen, setNewTripOpen] = useState(false);

  const countries = useLiveQuery(() => db.countries.toArray(), [], []);
  const subdivisions = useLiveQuery(() => db.subdivisions.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const destinations = useLiveQuery(() => db.tripDestinations.toArray(), [], []);
  const docs = useLiveQuery(() => db.travelDocs.toArray(), [], []);
  const tasks = useLiveQuery(() => db.tasks.toArray(), [], []);
  const transportLegs = useLiveQuery(() => db.transportLegs.toArray(), [], []);
  const lodgings = useLiveQuery(() => db.lodgings.toArray(), [], []);
  const wishes = useLiveQuery(() => db.wishes.toArray(), [], []);
  const places = useLiveQuery(() => db.places.toArray(), [], []);
  const routeLines = useLiveQuery(() => db.routeLines.toArray(), [], []);
  const settings = useLiveQuery(() => db.settings.get('singleton'));

  const backupReminder = useMemo(() => isBackupReminderDue(settings), [settings]);
  const activeOnTrip = useMemo(() => resolveActiveOnTrip(trips, settings), [trips, settings]);
  const homeCoords = settings?.casa ?? DEFAULT_HOME;

  const travelStats = useMemo(
    () =>
      computeTravelStats({
        countries,
        subdivisions,
        cities,
        trips,
        destinations,
        places,
        homeCoords,
      }),
    [countries, subdivisions, cities, trips, destinations, places, homeCoords],
  );

  const stats = useMemo(() => {
    const visitedCountries = countries.filter(
      (c) => !c.isTerritorio && (c.status === 'visitado' || c.status === 'explorado'),
    );
    const exploredCount = countries.filter((c) => !c.isTerritorio && c.status === 'explorado').length;
    const brVisited = subdivisions.filter(
      (s) => s.countryIso2 === 'BR' && (s.status === 'visitado' || s.status === 'explorado'),
    ).length;
    const ukVisited = subdivisions.filter(
      (s) => s.countryIso2 === 'GB' && (s.status === 'visitado' || s.status === 'explorado'),
    ).length;
    const visitedCities = cities.filter(
      (c) => c.status === 'visitado' || c.status === 'explorado',
    ).length;
    const continents = Array.from(new Set(visitedCountries.map((c) => c.continente)));
    const completedTrips = trips.filter((t) => t.status === 'concluida').length;
    const activeTripsCount = trips.filter((t) => ACTIVE_TRIP_STATUSES.has(t.status)).length;
    const worldPercent = new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format((visitedCountries.length / TOTAL_SOVEREIGN_COUNTRIES) * 100);

    return {
      visitedCount: visitedCountries.length,
      exploredCount,
      brVisited,
      ukVisited,
      visitedCities,
      continents,
      completedTrips,
      activeTripsCount,
      worldPercent,
      wishesCount: wishes.length,
    };
  }, [countries, subdivisions, cities, trips, wishes]);

  const upcomingTrips = useMemo(() => {
    const active = trips.filter((t) => ACTIVE_TRIP_STATUSES.has(t.status));
    return [...active].sort((a, b) => {
      if (a.inicio && b.inicio) return a.inicio.localeCompare(b.inicio);
      if (a.inicio) return -1;
      if (b.inicio) return 1;
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
  }, [trips]);

  const nextTrip = upcomingTrips[0];
  const laterTrips = upcomingTrips.slice(1, 4);

  const cityNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cities) map.set(c.id, c.nome);
    return map;
  }, [cities]);

  const pendingItems = useMemo(
    () =>
      computePendingAlerts({
        trips,
        destinations,
        cities,
        countries,
        docs,
        tasks,
        transportLegs,
        lodgings,
      }),
    [trips, destinations, cities, countries, docs, tasks, transportLegs, lodgings],
  );

  const todayFormatted = formatLongDate(new Date().toISOString().slice(0, 10)).toUpperCase();
  const nextTripDays = nextTrip ? daysUntil(nextTrip.inicio) : null;
  const nextTripDestNames = nextTrip
    ? destinations
        .filter((d) => d.tripId === nextTrip.id)
        .sort((a, b) => a.ordem - b.ordem)
        .map((d) => cityNameById.get(d.cityId))
        .filter(Boolean)
    : [];

  return (
    <div>
      <PageHeader
        eyebrow={todayFormatted}
        title="Visão geral"
        action={
          <Button onClick={() => setNewTripOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova viagem
          </Button>
        }
      />

      {activeOnTrip && (
        <div
          role="region"
          aria-label="Modo Em viagem ativo"
          className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/35 bg-[var(--primary)]/10 px-4 py-3 text-xs"
        >
          <span className="flex items-center gap-2 text-[var(--text-primary)]">
            <Compass className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
            <span>
              <strong>Você está em viagem:</strong> {activeOnTrip.nome} ·{' '}
              {formatPeriodRange(activeOnTrip.inicio, activeOnTrip.fim, activeOnTrip.dataEmAberto)}
            </span>
          </span>
          <Button size="sm" onClick={() => navigate('/em-viagem')}>
            Abrir painel Em viagem
          </Button>
        </div>
      )}

      {backupReminder.due && (
        <div
          role="status"
          className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            Último backup completo feito há {backupReminder.daysSince} dias.
          </span>
          <Link to="/dados" className="font-semibold text-[var(--primary)] hover:underline">
            Fazer backup agora
          </Link>
        </div>
      )}

      {/* Bloco superior: Mini mapa + grade de KPIs */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6 flex flex-col justify-between">
          <div
            onClick={() => navigate('/atlas')}
            role="button"
            tabIndex={0}
            aria-label="Abrir Meu atlas completo"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') navigate('/atlas');
            }}
            className="group cursor-pointer rounded-2xl transition hover:opacity-95"
          >
            <WorldAtlasMap
              mode="mini"
              countries={countries}
              subdivisions={subdivisions}
              cities={cities}
              routeLines={routeLines}
            />
          </div>

          <div className="mt-4 flex items-baseline justify-between gap-2 text-sm">
            <p className="text-[var(--text-secondary)]">
              <strong className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
                {stats.visitedCount}
              </strong>{' '}
              de {TOTAL_SOVEREIGN_COUNTRIES} países · {stats.worldPercent}% do mundo
            </p>
            <Link to="/atlas" className="text-xs font-medium text-[var(--primary)] hover:underline">
              Ver atlas completo
            </Link>
          </div>
        </Card>

        <div className="lg:col-span-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <KpiCard value={String(stats.visitedCount)} label="países visitados" />
          <KpiCard value={String(stats.exploredCount)} label="explorados a fundo" />
          <KpiCard value={`${stats.brVisited}/27`} label="estados do Brasil" />
          <KpiCard value={`${stats.ukVisited}/4`} label="nações do Reino Unido" />
          <KpiCard value={String(stats.visitedCities)} label="cidades visitadas" />
          <KpiCard
            value={String(stats.continents.length)}
            label="continentes"
            sub={stats.continents.join(', ')}
          />
          <KpiCard value={String(stats.completedTrips)} label="viagens realizadas" />
          <KpiCard value={String(stats.activeTripsCount)} label="viagens em preparo" />
          <KpiCard value={String(stats.wishesCount)} label="destinos desejados" />
        </div>
      </section>

      <CelestialDivider />

      {/* Bloco inferior: Próxima viagem + Depois dela | Pendências + Ações rápidas */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <div>
            <h2 className="mb-3 font-serif text-lg font-medium text-[var(--text-primary)]">
              Próxima viagem
            </h2>

            {nextTrip ? (
              <Card
                interactive
                onClick={() => navigate(`/viagens/${nextTrip.id}/resumo`)}
                className="cursor-pointer overflow-hidden p-0"
              >
                <div className="flex flex-col sm:flex-row">
                  <div className="atlas-sidebar-gradient flex min-w-[132px] flex-col items-center justify-center px-5 py-5 text-center text-white">
                    <span className="font-serif text-4xl font-semibold leading-none">
                      {nextTripDays !== null ? Math.max(0, nextTripDays) : '—'}
                    </span>
                    <span className="mt-1.5 text-[11px] text-white/85">
                      {nextTripDays !== null ? 'dias para partir' : 'data em aberto'}
                    </span>
                  </div>

                  <div className="flex-1 p-5">
                    <Badge variant={TRIP_STATUS_META[nextTrip.status].badgeVariant}>
                      {TRIP_STATUS_META[nextTrip.status].label}
                    </Badge>
                    <h3 className="mt-2 font-serif text-xl font-semibold text-[var(--text-primary)]">
                      {nextTrip.nome}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {formatPeriodRange(nextTrip.inicio, nextTrip.fim, nextTrip.dataEmAberto)}
                    </p>
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      {nextTripDestNames.length > 0
                        ? nextTripDestNames.join(' · ')
                        : 'Sem destinos ainda.'}
                    </p>
                  </div>
                </div>
              </Card>
            ) : (
              <Card>
                <p className="text-sm text-[var(--text-muted)]">
                  Nenhuma viagem futura planejada ainda.
                </p>
              </Card>
            )}
          </div>

          {laterTrips.length > 0 && (
            <div>
              <h2 className="mb-3 font-serif text-lg font-medium text-[var(--text-primary)]">
                Depois dela
              </h2>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {laterTrips.map((trip) => {
                  const sheet = calculateTripBasicSheet(trip, destinations);
                  const tripDocsPending = docs.filter(
                    (d) => d.tripId === trip.id && d.situacao !== 'obtido',
                  );
                  const destList = destinations
                    .filter((d) => d.tripId === trip.id)
                    .map((d) => cityNameById.get(d.cityId))
                    .filter(Boolean);

                  return (
                    <Card
                      key={trip.id}
                      interactive
                      onClick={() => navigate(`/viagens/${trip.id}/resumo`)}
                      className="cursor-pointer flex flex-col justify-between gap-3 p-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={TRIP_STATUS_META[trip.status].badgeVariant}>
                            {TRIP_STATUS_META[trip.status].label}
                          </Badge>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {formatCountdownLabel(trip.inicio, trip.dataEmAberto)}
                          </span>
                        </div>

                        <h3 className="mt-2 font-serif text-base font-semibold text-[var(--text-primary)]">
                          {trip.nome}
                        </h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          {destList.length > 0 ? destList.join(' · ') : 'Destino a definir'}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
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

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                          <span>Ficha básica</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {sheet.score}/4
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--primary)] transition-all"
                            style={{ width: `${(sheet.score / 4) * 100}%` }}
                          />
                        </div>

                        {tripDocsPending.length > 0 && (
                          <Badge variant="alert" className="mt-1">
                            <AlertCircle className="h-3 w-3" aria-hidden="true" />
                            {tripDocsPending[0].descricao}
                          </Badge>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <h2 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                Pendências
              </h2>
              <Badge variant="reserved">{pendingItems.length}</Badge>
            </div>

            <Card className="p-0 overflow-hidden">
              {pendingItems.length === 0 ? (
                <p className="p-5 text-sm text-[var(--text-muted)]">
                  Nenhuma pendência no momento.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {pendingItems.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={item.to}
                        className="flex items-start gap-3 px-4 py-3 transition hover:bg-[var(--bg-subtle)]"
                      >
                        <span
                          className={cn(
                            'mt-1 h-2.5 w-2.5 shrink-0 rounded-full',
                            item.severity === 'high'
                              ? 'bg-[var(--chip-alert-fg)]'
                              : item.severity === 'medium'
                                ? 'bg-[var(--chip-reserved-fg)]'
                                : 'border border-[var(--text-muted)]/60',
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            {item.title}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">{item.subtitle}</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[11px] text-[var(--text-muted)]">
                Calculadas a partir das viagens, tarefas, documentos e reservas.
              </div>
            </Card>
          </div>

          <div>
            <h2 className="mb-3 font-serif text-lg font-medium text-[var(--text-primary)]">
              Ações rápidas
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <QuickActionButton
                icon={<Briefcase className="h-4 w-4" />}
                label="Criar viagem"
                onClick={() => setNewTripOpen(true)}
              />
              <QuickActionButton
                icon={<Sparkles className="h-4 w-4" />}
                label="Adicionar desejo"
                onClick={() => navigate('/desejos')}
              />
              <QuickActionButton
                icon={<Globe className="h-4 w-4" />}
                label="Raspar um país"
                onClick={() => navigate('/atlas')}
              />
              <QuickActionButton
                icon={<Wallet className="h-4 w-4" />}
                label="Registrar gasto"
                sub={nextTrip?.nome}
                onClick={() =>
                  nextTrip
                    ? navigate(`/viagens/${nextTrip.id}/financeiro`)
                    : navigate('/financeiro')
                }
              />
              <QuickActionButton
                icon={<Route className="h-4 w-4" />}
                label="Atividade no roteiro"
                sub={nextTrip?.nome}
                onClick={() =>
                  nextTrip ? navigate(`/viagens/${nextTrip.id}/roteiro`) : navigate('/roteiros')
                }
              />
              <QuickActionButton
                icon={<CheckSquare className="h-4 w-4" />}
                label="Criar tarefa"
                onClick={() => navigate('/checklist')}
              />
              <QuickActionButton
                icon={<BookOpen className="h-4 w-4" />}
                label="Registrar memória"
                sub={trips.find((t) => t.status === 'concluida')?.nome}
                onClick={() => {
                  const completed = trips.find((t) => t.status === 'concluida');
                  navigate(completed ? `/viagens/${completed.id}/diario` : '/diario');
                }}
              />
            </div>
          </div>
        </div>
      </section>

      <CelestialDivider />

      {/* Bloco Estatísticas, Conquistas e Linha do tempo (calculados dinamicamente) */}
      <section className="space-y-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="font-serif text-lg font-medium text-[var(--text-primary)]">
              Estatísticas e ritmo
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <KpiCard
                value={new Intl.NumberFormat('pt-BR').format(travelStats.totalKmApprox)}
                label="km aproximados"
                sub="Ida e volta das viagens ativas/concluídas"
              />
              <KpiCard
                value={String(travelStats.totalDaysTraveled)}
                label="dias viajados"
                sub="Soma dos períodos realizados ou em curso"
              />
              <KpiCard
                value={travelStats.mostVisitedContinent?.name ?? '—'}
                label="continente mais visitado"
                sub={
                  travelStats.mostVisitedContinent
                    ? `${travelStats.mostVisitedContinent.count} países`
                    : 'Marque países no atlas'
                }
              />
              <KpiCard
                value={String(routeLines.length)}
                label="rotas desenhadas"
                sub="Sincronizadas no 2D e 3D"
              />
            </div>

            {travelStats.countriesPerYear.length > 0 && (
              <Card className="p-4 space-y-2">
                <SectionLabel>Viagens e países por ano</SectionLabel>
                <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                  {travelStats.countriesPerYear.map((row) => (
                    <li key={row.year} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="font-semibold text-[var(--text-primary)]">{row.year}</span>
                      <span className="text-[var(--text-secondary)] text-right">
                        {row.tripCount} {row.tripCount === 1 ? 'viagem' : 'viagens'}
                        {row.countries.length > 0 ? ` · ${row.countries.join(', ')}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                Conquistas e linha do tempo
              </h2>
              <span className="text-xs text-[var(--text-muted)]">
                {travelStats.achievements.filter((a) => a.achieved).length}/
                {travelStats.achievements.length} desbloqueadas
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {travelStats.achievements.map((ach) => (
                <div
                  key={ach.id}
                  className={cn(
                    'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs transition',
                    ach.achieved
                      ? 'border-[var(--primary)]/35 bg-[var(--primary)]/8 text-[var(--text-primary)]'
                      : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-muted)]',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                      ach.achieved
                        ? 'bg-[var(--primary)] text-white'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
                    )}
                    aria-hidden="true"
                  >
                    {ach.achieved ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Award className="h-3 w-3" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[var(--text-primary)] truncate">
                        {ach.title}
                      </p>
                      <span className="text-[10px] font-medium">
                        {ach.current}/{ach.target}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{ach.description}</p>
                  </div>
                </div>
              ))}
            </div>

            {travelStats.timeline.length > 0 && (
              <Card className="p-4 space-y-2.5">
                <SectionLabel>Linha do tempo de viagens</SectionLabel>
                <ol className="space-y-2 border-l border-[var(--border-card)] pl-4">
                  {travelStats.timeline.slice(0, 6).map((entry) => (
                    <li key={entry.trip.id} className="relative text-xs">
                      <span
                        className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-card-solid)] bg-[var(--primary)]"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          to={`/viagens/${entry.trip.id}/resumo`}
                          className="font-semibold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
                        >
                          {entry.trip.nome}
                        </Link>
                        <Badge variant={TRIP_STATUS_META[entry.trip.status].badgeVariant}>
                          {TRIP_STATUS_META[entry.trip.status].label}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {formatPeriodRange(
                          entry.trip.inicio,
                          entry.trip.fim,
                          entry.trip.dataEmAberto,
                        )}
                        {entry.destinationNames.length > 0
                          ? ` · ${entry.destinationNames.join(', ')}`
                          : ''}
                      </p>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
          </div>
        </div>
      </section>

      <TripFormModal
        open={newTripOpen}
        onClose={() => setNewTripOpen(false)}
        onSaved={(created) => navigate(`/viagens/${created.id}/resumo`)}
      />
    </div>
  );
}

function KpiCard({ value, label, sub }: { value: string; label: string; sub?: string }) {
  return (
    <Card className="flex flex-col justify-between p-4">
      <span className="font-serif text-3xl font-semibold leading-none text-[var(--text-primary)]">
        {value}
      </span>
      <div className="mt-2">
        <p className="text-xs font-medium text-[var(--text-secondary)]">{label}</p>
        {sub && <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">{sub}</p>}
      </div>
    </Card>
  );
}

function QuickActionButton({
  icon,
  label,
  sub,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  sub?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="atlas-card flex items-start gap-2.5 px-3.5 py-3 text-left transition hover:bg-[var(--bg-card-hover)] cursor-pointer"
    >
      <span className="mt-0.5 text-[var(--primary)]" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-[var(--text-primary)]">{label}</span>
        {sub && <span className="block truncate text-[11px] text-[var(--text-muted)]">{sub}</span>}
      </span>
    </button>
  );
}
