import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BedDouble,
  Check,
  CheckSquare,
  FileText,
  Info,
  MapPin,
  Plane,
  Route,
  Wallet,
} from 'lucide-react';
import { WorldAtlasMap } from '@/components/atlas/WorldAtlasMap';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type {
  City,
  Country,
  Settings,
  Subdivision,
  Trip,
  TripDestination,
} from '@/types/models';
import { cn } from '@/utils/cn';
import {
  TRIP_STATUS_META,
  calculateTripBasicSheet,
  formatDateTime,
  formatMoney,
  formatPeriodWithoutDuration,
  formatShortDate,
} from '@/utils/format';
import type { PendingAlert } from '@/utils/pendingAlerts';

interface TripSummaryTabProps {
  trip: Trip;
  destinations: TripDestination[];
  cities: City[];
  countries: Country[];
  subdivisions: Subdivision[];
  settings?: Settings;
  counts: {
    places: number;
    activities: number;
    legs: number;
    lodgings: number;
    transitNights?: number;
    docs: number;
    tasksPending: number;
    tasksTotal: number;
    packingDone?: number;
    packingTotal?: number;
    practicalInfos?: number;
    expenses: number;
  };
  pendingAlerts?: PendingAlert[];
}

export function TripSummaryTab({
  trip,
  destinations,
  cities,
  countries,
  subdivisions,
  settings,
  counts,
  pendingAlerts = [],
}: TripSummaryTabProps) {
  const statusMeta = TRIP_STATUS_META[trip.status];
  const sheet = calculateTripBasicSheet(trip, destinations);

  const cityById = new Map<string, City>();
  for (const c of cities) cityById.set(c.id, c);

  const countryByIso2 = new Map<string, Country>();
  for (const c of countries) countryByIso2.set(c.iso2, c);

  const tripCountryIso2s = new Set<string>();
  for (const d of destinations) {
    const city = cityById.get(d.cityId);
    if (city) tripCountryIso2s.add(city.countryIso2);
  }

  const budgetCurrency = trip.orcamento?.moeda;
  const cachedRate =
    budgetCurrency && budgetCurrency !== 'BRL' ? settings?.rateCache?.[budgetCurrency] : undefined;
  const convertedBRL =
    trip.orcamento && cachedRate ? trip.orcamento.valor * cachedRate.taxaBRL : null;

  const planningCards = [
    {
      tab: 'destinos',
      label: 'Destinos',
      value: `${destinations.length} ${destinations.length === 1 ? 'parada' : 'paradas'}`,
      icon: MapPin,
    },
    {
      tab: 'lugares',
      label: 'Lugares no mapa',
      value: `${counts.places} salvos`,
      icon: MapPin,
    },
    {
      tab: 'roteiro',
      label: 'Roteiro',
      value: `${counts.activities} atividades`,
      icon: Route,
    },
    {
      tab: 'transporte',
      label: 'Transporte',
      value: `${counts.legs} trechos`,
      icon: Plane,
    },
    {
      tab: 'hospedagem',
      label: 'Hospedagem',
      value: `${counts.lodgings} ${counts.lodgings === 1 ? 'estadia' : 'estadias'}${
        (counts.transitNights ?? 0) > 0 ? ` · ${counts.transitNights} em trânsito` : ''
      }`,
      icon: BedDouble,
    },
    {
      tab: 'documentos',
      label: 'Documentos',
      value: `${counts.docs} vinculados`,
      icon: FileText,
    },
    {
      tab: 'checklist',
      label: 'Checklist e mala',
      value:
        (counts.packingTotal ?? 0) > 0
          ? `${counts.tasksTotal - counts.tasksPending}/${counts.tasksTotal} tarefas · ${
              counts.packingDone ?? 0
            }/${counts.packingTotal} mala`
          : `${counts.tasksTotal - counts.tasksPending}/${counts.tasksTotal} tarefas`,
      icon: CheckSquare,
    },
    {
      tab: 'informacoes',
      label: 'Informações práticas',
      value: `${counts.practicalInfos ?? 0} registros`,
      icon: Info,
    },
    {
      tab: 'financeiro',
      label: 'Financeiro',
      value: `${counts.expenses} lançamentos`,
      icon: Wallet,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Card Ficha */}
        <Card className="lg:col-span-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Ficha</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <SectionLabel>Status</SectionLabel>
                <div className="mt-1">
                  <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
                </div>
              </div>
              <div>
                <SectionLabel>Período</SectionLabel>
                <p className="mt-1 text-sm text-[var(--text-primary)]">
                  {formatPeriodWithoutDuration(trip.inicio, trip.fim, trip.dataEmAberto)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <SectionLabel>Interesses</SectionLabel>
                {trip.interesses.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {trip.interesses.map((item) => (
                      <Badge key={item}>{item}</Badge>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">Nenhum informado</p>
                )}
              </div>

              <div>
                <SectionLabel>Caminhada</SectionLabel>
                <p className="mt-1 text-sm capitalize text-[var(--text-primary)]">
                  {trip.caminhada}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <SectionLabel>Participantes</SectionLabel>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {trip.participantes.map((p) => (
                    <Badge key={p}>{p}</Badge>
                  ))}
                </div>
              </div>

              <div>
                <SectionLabel>Orçamento previsto</SectionLabel>
                {trip.orcamento ? (
                  <div className="mt-1">
                    <p className="font-serif text-xl font-semibold text-[var(--text-primary)]">
                      {formatMoney(trip.orcamento.valor, trip.orcamento.moeda)}
                    </p>
                    {convertedBRL !== null && cachedRate && (
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        ≈ {formatMoney(convertedBRL, 'BRL')} · cotação automática{' '}
                        {cachedRate.taxaBRL.toLocaleString('pt-BR', {
                          minimumFractionDigits: 4,
                        })}{' '}
                        em {formatShortDate(cachedRate.data)} · Rates by {cachedRate.fonte}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-[var(--text-muted)]">—</p>
                )}
              </div>
            </div>

            <div>
              <SectionLabel>Objetivos</SectionLabel>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {trip.objetivos || 'Ainda não definidos.'}
              </p>
            </div>
          </div>

          <p className="border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
            Criada em {formatDateTime(trip.createdAt)} · atualizada em{' '}
            {formatDateTime(trip.updatedAt)}
          </p>
        </Card>

        {/* Card Percurso */}
        <Card className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Percurso
            </h2>
            <Link
              to={`/viagens/${trip.id}/destinos`}
              className="text-xs font-medium text-[var(--primary)] hover:underline"
            >
              Editar destinos
            </Link>
          </div>

          <WorldAtlasMap
            mode="mini"
            countries={countries}
            subdivisions={subdivisions}
            cities={cities}
            highlightCountryIso2s={tripCountryIso2s}
          />

          {destinations.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Sem destinos ainda. Adicione cidades na aba Destinos para montar o percurso.
            </p>
          ) : (
            <ol className="space-y-2">
              {destinations.map((dest) => {
                const city = cityById.get(dest.cityId);
                const country = city ? countryByIso2.get(city.countryIso2) : undefined;
                return (
                  <li key={dest.id} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[11px] font-semibold text-white">
                      {dest.ordem}
                    </span>
                    <div className="min-w-0">
                      <Link
                        to={`/viagens/${trip.id}/destinos`}
                        className="text-sm font-medium text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
                      >
                        {city?.nome ?? dest.cityId}
                        {country ? `, ${country.nome}` : ''}
                      </Link>
                      <p className="text-xs text-[var(--text-muted)]">
                        {dest.inicio && dest.fim
                          ? formatPeriodWithoutDuration(dest.inicio, dest.fim)
                          : 'Datas a definir'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Ficha básica {sheet.score}/4
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'Datas', ok: sheet.datas },
                { key: 'Destinos', ok: sheet.destinos },
                { key: 'Orçamento', ok: sheet.orcamento },
                { key: 'Objetivos', ok: sheet.objetivos },
              ].map((item) => (
                <Badge key={item.key} variant={item.ok ? 'done' : 'neutral'}>
                  {item.ok && <Check className="h-3 w-3" aria-hidden="true" />}
                  {item.key}
                </Badge>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Grade extensível Planejamento (§4.5.1) */}
      <section aria-labelledby="trip-planning-heading">
        <h2
          id="trip-planning-heading"
          className="mb-3 font-serif text-lg font-semibold text-[var(--text-primary)]"
        >
          Planejamento
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {planningCards.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.tab} to={`/viagens/${trip.id}/${item.tab}`}>
                <Card interactive className="h-full p-4">
                  <div className="flex items-center justify-between text-[var(--primary)]">
                    <SectionLabel>{item.label}</SectionLabel>
                    <Icon className="h-4 w-4 opacity-80" aria-hidden="true" />
                  </div>
                  <p className="mt-2 font-serif text-lg font-semibold text-[var(--text-primary)]">
                    {item.value}
                  </p>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {pendingAlerts.length > 0 && (
        <section aria-labelledby="trip-pending-heading">
          <div className="mb-3 flex items-center gap-2">
            <h2
              id="trip-pending-heading"
              className="font-serif text-lg font-semibold text-[var(--text-primary)]"
            >
              Pendências desta viagem
            </h2>
            <Badge variant="reserved">{pendingAlerts.length}</Badge>
          </div>
          <Card className="p-0 overflow-hidden">
            <ul className="divide-y divide-[var(--border-subtle)]">
              {pendingAlerts.map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.to}
                    className="flex items-start gap-3 px-4 py-3 transition hover:bg-[var(--bg-subtle)]"
                  >
                    <AlertCircle
                      className={cn(
                        'mt-0.5 h-4 w-4 shrink-0',
                        item.severity === 'high'
                          ? 'text-[var(--chip-alert-fg)]'
                          : 'text-[var(--primary)]',
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">{item.subtitle}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
