import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/db/database';
import {
  TRAVEL_DOC_STATUS_BADGE,
  TRAVEL_DOC_STATUS_LABELS,
  TRAVEL_DOC_TYPE_LABELS,
  deleteTravelDoc,
  evaluateTravelDocAlerts,
  restoreTravelDoc,
  updateTravelDocStatus,
  type TravelDocAlert,
} from '@/db/documentActions';
import { TravelDocModal } from '@/components/documents/TravelDocModal';
import { EmptyState } from '@/components/layout/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { TravelDoc, TravelDocStatus, Trip } from '@/types/models';
import { cn } from '@/utils/cn';
import { formatMoney, formatShortDate } from '@/utils/format';

const ACTIVE_TRIP_STATUSES = new Set<Trip['status']>([
  'ideia',
  'planejamento',
  'reservada',
  'andamento',
]);

export function DocumentsPage() {
  const docs = useLiveQuery(() => db.travelDocs.toArray(), [], []);
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const countries = useLiveQuery(() => db.countries.orderBy('nome').toArray(), [], []);
  const destinations = useLiveQuery(() => db.tripDestinations.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);

  const [scopeFilter, setScopeFilter] = useState<'todos' | 'pessoal' | 'viagem'>('todos');
  const [statusFilter, setStatusFilter] = useState<TravelDocStatus | ''>('');
  const [query, setQuery] = useState('');
  const [modalState, setModalState] = useState<{ open: boolean; doc?: TravelDoc | null }>({
    open: false,
  });

  const tripById = useMemo(() => new Map(trips.map((t) => [t.id, t])), [trips]);
  const countryByIso2 = useMemo(() => new Map(countries.map((c) => [c.iso2, c])), [countries]);
  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);

  const activeIntlTrips = useMemo(() => {
    return trips.filter((t) => {
      if (!ACTIVE_TRIP_STATUSES.has(t.status)) return false;
      return destinations.some((d) => {
        if (d.tripId !== t.id) return false;
        const c = cityById.get(d.cityId);
        return Boolean(c && c.countryIso2 !== 'BR');
      });
    });
  }, [trips, destinations, cityById]);

  const alertsByDocId = useMemo(() => {
    const map = new Map<string, TravelDocAlert[]>();
    for (const doc of docs) {
      const list: TravelDocAlert[] = [];
      const linkedTrip = doc.tripId ? tripById.get(doc.tripId) : undefined;
      list.push(...evaluateTravelDocAlerts(doc, linkedTrip));

      if (doc.escopo === 'pessoal' && doc.tipo === 'passaporte') {
        for (const trip of activeIntlTrips) {
          const tripAlerts = evaluateTravelDocAlerts(doc, trip).filter(
            (a) => a.code === 'expires_before_trip' || a.code === 'passport_six_months',
          );
          list.push(...tripAlerts);
        }
      }

      if (list.length > 0) {
        map.set(doc.id, list);
      }
    }
    return map;
  }, [docs, tripById, activeIntlTrips]);

  const docAlertsFlat = useMemo(() => {
    const items: Array<{ doc: TravelDoc; alert: TravelDocAlert }> = [];
    for (const doc of docs) {
      const docAlerts = alertsByDocId.get(doc.id) ?? [];
      for (const alert of docAlerts) {
        items.push({ doc, alert });
      }
    }
    return items;
  }, [docs, alertsByDocId]);

  const stats = useMemo(() => {
    const personal = docs.filter((d) => d.escopo === 'pessoal').length;
    const perTrip = docs.filter((d) => d.escopo === 'viagem').length;
    const attention = docs.filter(
      (d) => d.situacao !== 'obtido' || alertsByDocId.has(d.id),
    ).length;
    return { total: docs.length, personal, perTrip, attention };
  }, [docs, alertsByDocId]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR');
    return docs
      .filter((d) => {
        if (scopeFilter !== 'todos' && d.escopo !== scopeFilter) return false;
        if (statusFilter && d.situacao !== statusFilter) return false;
        if (!q) return true;
        const tripName = d.tripId ? tripById.get(d.tripId)?.nome ?? '' : '';
        const countryName = d.paisEmissor ? countryByIso2.get(d.paisEmissor)?.nome ?? '' : '';
        const typeLabel = TRAVEL_DOC_TYPE_LABELS[d.tipo];
        return `${d.descricao} ${typeLabel} ${tripName} ${countryName}`
          .toLocaleLowerCase('pt-BR')
          .includes(q);
      })
      .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
  }, [docs, scopeFilter, statusFilter, query, tripById, countryByIso2]);

  const handleMarkObtained = async (doc: TravelDoc) => {
    await updateTravelDocStatus(doc.id, 'obtido');
    toast.success(`"${doc.descricao}" marcado como Obtido.`);
  };

  const handleDelete = async (doc: TravelDoc) => {
    const snapshot = await deleteTravelDoc(doc.id);
    if (!snapshot) return;
    toast(`Documento "${doc.descricao}" excluído.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreTravelDoc(snapshot);
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documentos"
        subtitle="Situação de passaportes, vistos, vacinas, seguros e comprovantes — sem armazenar números completos ou arquivos."
        action={
          <Button onClick={() => setModalState({ open: true, doc: null })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo documento
          </Button>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {stats.total}
          </p>
          <p className="text-xs text-[var(--text-muted)]">documentos cadastrados</p>
        </Card>
        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {stats.personal}
          </p>
          <p className="text-xs text-[var(--text-muted)]">pessoais</p>
        </Card>
        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {stats.perTrip}
          </p>
          <p className="text-xs text-[var(--text-muted)]">vinculados a viagens</p>
        </Card>
        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--chip-alert-fg)]">
            {stats.attention}
          </p>
          <p className="text-xs text-[var(--text-muted)]">pendentes ou com alerta</p>
        </Card>
      </div>

      {/* Alertas de validade e prazos */}
      {docAlertsFlat.length > 0 && (
        <Card className="border-[var(--chip-alert-fg)]/35 bg-[var(--chip-alert-bg)]/35 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--chip-alert-fg)]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Alertas de validade e prazos ({docAlertsFlat.length})</span>
          </div>
          <ul className="space-y-1.5 text-xs">
            {docAlertsFlat.map(({ doc, alert }, idx) => (
              <li key={`${doc.id}-${alert.code}-${idx}`} className="flex flex-wrap items-center gap-2">
                <strong className="text-[var(--text-primary)]">{doc.descricao}:</strong>
                <span className="text-[var(--text-secondary)]">{alert.message}</span>
                {doc.tripId && (
                  <Link
                    to={`/viagens/${doc.tripId}/documentos`}
                    className="font-medium text-[var(--primary)] hover:underline"
                  >
                    Ver na viagem
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'todos' as const, label: 'Todos' },
            { id: 'pessoal' as const, label: 'Pessoais' },
            { id: 'viagem' as const, label: 'Por viagem' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScopeFilter(tab.id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer',
                scopeFilter === tab.id
                  ? 'bg-[var(--primary)] text-white'
                  : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
              )}
            >
              {tab.label}
            </button>
          ))}

          <select
            aria-label="Filtrar por situação"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TravelDocStatus | '')}
            className="rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
          >
            <option value="">Todas as situações</option>
            {(Object.entries(TRAVEL_DOC_STATUS_LABELS) as [TravelDocStatus, string][]).map(
              ([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ),
            )}
          </select>
        </div>

        <label className="relative w-full sm:w-72">
          <span className="sr-only">Buscar documentos</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar documento, país ou viagem…"
            className="w-full rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] py-1.5 pr-3 pl-8 text-xs"
          />
        </label>
      </div>

      {/* Lista de documentos */}
      {filteredDocs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="Nenhum documento encontrado"
          description="Cadastre passaportes, vacinas, vistos ou apólices de seguro viagem para acompanhar prazos e validades."
          action={
            <Button onClick={() => setModalState({ open: true, doc: null })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo documento
            </Button>
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filteredDocs.map((doc) => {
              const trip = doc.tripId ? tripById.get(doc.tripId) : undefined;
              const countryName = doc.paisEmissor
                ? countryByIso2.get(doc.paisEmissor)?.nome
                : undefined;
              const docAlerts = alertsByDocId.get(doc.id) ?? [];

              return (
                <li
                  key={doc.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between hover:bg-[var(--bg-subtle)]/50"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <FileText
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]"
                      aria-hidden="true"
                    />
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {TRAVEL_DOC_TYPE_LABELS[doc.tipo]} · {doc.descricao}
                        {doc.ultimos4 ? (
                          <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                            (final {doc.ultimos4})
                          </span>
                        ) : null}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)]">
                        <span>
                          {doc.escopo === 'pessoal'
                            ? 'Documento pessoal'
                            : trip
                              ? `Viagem: ${trip.nome}`
                              : 'Viagem'}
                        </span>
                        {countryName && <span>{countryName}</span>}
                        {doc.validade && <span>Validade: {formatShortDate(doc.validade)}</span>}
                        {doc.prazoObter && doc.situacao !== 'obtido' && (
                          <span>Prazo: {formatShortDate(doc.prazoObter)}</span>
                        )}
                        {doc.custo && <span>{formatMoney(doc.custo.valor, doc.custo.moeda)}</span>}
                      </div>

                      {doc.ondeGuardado && (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Guardado em: {doc.ondeGuardado}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3">
                        {trip && (
                          <Link
                            to={`/viagens/${trip.id}/documentos`}
                            className="text-[11px] font-medium text-[var(--primary)] hover:underline"
                          >
                            Abrir na viagem
                          </Link>
                        )}
                        {doc.link && (
                          <a
                            href={doc.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--primary)] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            Abrir referência externa
                          </a>
                        )}
                      </div>

                      {docAlerts.map((alert, idx) => (
                        <p
                          key={`${alert.code}-${idx}`}
                          className={cn(
                            'text-[11px] font-medium',
                            alert.level === 'error'
                              ? 'text-[var(--chip-alert-fg)]'
                              : 'text-[var(--chip-reserved-fg)]',
                          )}
                        >
                          {alert.message}
                        </p>
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Badge variant={TRAVEL_DOC_STATUS_BADGE[doc.situacao]}>
                      {TRAVEL_DOC_STATUS_LABELS[doc.situacao]}
                    </Badge>
                    {doc.situacao !== 'obtido' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleMarkObtained(doc)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Marcar obtido
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => setModalState({ open: true, doc })}
                      aria-label={`Editar ${doc.descricao}`}
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(doc)}
                      aria-label={`Excluir ${doc.descricao}`}
                      className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <TravelDocModal
        open={modalState.open}
        doc={modalState.doc}
        trips={trips}
        countries={countries}
        onClose={() => setModalState({ open: false, doc: null })}
      />
    </div>
  );
}
