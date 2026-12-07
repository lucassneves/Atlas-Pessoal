import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  Check,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  buildTripTimeline,
  deleteMemory,
  restoreMemory,
  toggleMemoryFavorite,
} from '@/db/diaryActions';
import { computeTripFinanceSummary } from '@/db/financeActions';
import { MemoryModal } from '@/components/diary/MemoryModal';
import { TripReviewModal } from '@/components/diary/TripReviewModal';
import { PlacePinBadge } from '@/components/places/PlacePinBadge';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type {
  Activity,
  BudgetLine,
  City,
  Country,
  Expense,
  Memory,
  Place,
  Settings,
  Trip,
  TripDestination,
} from '@/types/models';
import { cn } from '@/utils/cn';
import {
  formatMoney,
  formatPeriodWithoutDuration,
  formatShortDate,
} from '@/utils/format';

interface TripDiaryTabProps {
  trip: Trip;
  trips: Trip[];
  destinations: TripDestination[];
  cities: City[];
  countries: Country[];
  places: Place[];
  activities: Activity[];
  memories: Memory[];
  expenses: Expense[];
  budgetLines: BudgetLine[];
  settings?: Settings;
}

type DiarySubTab = 'timeline' | 'memorias' | 'resumo';

export function TripDiaryTab({
  trip,
  trips,
  destinations,
  cities,
  countries,
  places,
  activities,
  memories,
  expenses,
  budgetLines,
  settings,
}: TripDiaryTabProps) {
  const [subTab, setSubTab] = useState<DiarySubTab>(() =>
    trip.status === 'concluida' ? 'resumo' : 'memorias',
  );
  const [memoryModal, setMemoryModal] = useState<{ open: boolean; memory?: Memory | null }>({
    open: false,
  });
  const [reviewModalOpen, setReviewModalOpen] = useState(false);

  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);
  const countryByIso2 = useMemo(() => new Map(countries.map((c) => [c.iso2, c])), [countries]);
  const placeById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const sortedMemories = useMemo(
    () =>
      [...memories].sort(
        (a, b) => b.data.localeCompare(a.data) || b.createdAt.localeCompare(a.createdAt),
      ),
    [memories],
  );

  const favoriteMemories = useMemo(
    () => sortedMemories.filter((m) => m.favorita),
    [sortedMemories],
  );

  const doneActivities = useMemo(
    () =>
      activities
        .filter((a) => a.situacao === 'realizada')
        .sort((a, b) => (a.data ?? '').localeCompare(b.data ?? '')),
    [activities],
  );

  const skippedActivities = useMemo(
    () => activities.filter((a) => a.situacao === 'nao_realizada'),
    [activities],
  );

  const timeline = useMemo(
    () => buildTripTimeline(trip, destinations, activities, memories, cities),
    [trip, destinations, activities, memories, cities],
  );

  const financeSummary = useMemo(
    () => computeTripFinanceSummary(trip, expenses, budgetLines, cities, settings?.rateCache),
    [trip, expenses, budgetLines, cities, settings?.rateCache],
  );

  const visitedPlacesCount = useMemo(
    () => places.filter((p) => !p.isCasa && p.situacao === 'visitado').length,
    [places],
  );

  const preferredPlaces = useMemo(() => {
    const ids = trip.lugaresPreferidosIds ?? [];
    return ids.map((id) => placeById.get(id)).filter((p): p is Place => Boolean(p));
  }, [trip.lugaresPreferidosIds, placeById]);

  const handleDeleteMemory = async (mem: Memory) => {
    const snapshot = await deleteMemory(mem.id);
    if (!snapshot) return;
    toast(`Memória "${mem.titulo}" excluída.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreMemory(snapshot);
        },
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Barra de sub-abas */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'timeline' as const, label: 'Linha do tempo' },
            { id: 'memorias' as const, label: `Memórias ${memories.length}` },
            { id: 'resumo' as const, label: 'Resumo pós-viagem' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer',
                subTab === item.id
                  ? 'bg-[var(--primary)] text-white'
                  : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <Button onClick={() => setMemoryModal({ open: true, memory: null })}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nova memória
        </Button>
      </div>

      {/* Sub-aba 1: Resumo pós-viagem */}
      {subTab === 'resumo' && (
        <Card className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
              Resumo pós-viagem
            </h2>
            <div className="no-print flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => window.print?.()}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Imprimir / PDF
              </Button>
              <Button size="sm" onClick={() => setReviewModalOpen(true)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Escrever avaliação
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Coluna esquerda */}
            <div className="lg:col-span-6 space-y-5">
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Avaliação pessoal
                </h3>
                {trip.avaliacaoEstrelas || trip.avaliacaoTexto ? (
                  <div className="mt-1.5 space-y-1.5">
                    {trip.avaliacaoEstrelas && (
                      <div
                        className="flex items-center gap-1"
                        aria-label={`Nota ${trip.avaliacaoEstrelas} de 5`}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={cn(
                              'h-4 w-4',
                              n <= trip.avaliacaoEstrelas!
                                ? 'fill-[var(--accent-gold)] text-[var(--accent-gold)]'
                                : 'text-[var(--text-muted)]',
                            )}
                          />
                        ))}
                      </div>
                    )}
                    {trip.avaliacaoTexto && (
                      <p className="text-sm text-[var(--text-secondary)]">{trip.avaliacaoTexto}</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">Ainda não escrita.</p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Destinos visitados
                </h3>
                {destinations.length === 0 ? (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Nenhum destino registrado.
                  </p>
                ) : (
                  <ol className="mt-2 space-y-2.5">
                    {destinations.map((dest) => {
                      const city = cityById.get(dest.cityId);
                      const country = city ? countryByIso2.get(city.countryIso2) : undefined;
                      return (
                        <li key={dest.id} className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[11px] font-semibold text-white">
                            {dest.ordem}
                          </span>
                          <div>
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              {city?.nome ?? dest.cityId}
                              {country ? `, ${country.nome}` : ''}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {dest.inicio && dest.fim
                                ? formatPeriodWithoutDuration(dest.inicio, dest.fim)
                                : 'Sem datas'}
                            </p>
                            {dest.nota && (
                              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                                {dest.nota}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Lugares preferidos
                </h3>
                {preferredPlaces.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {preferredPlaces.map((p) => (
                      <Link
                        key={p.id}
                        to={`/explorar?placeId=${p.id}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--primary)]"
                      >
                        <PlacePinBadge place={p} size="xs" />
                        {p.nome}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {visitedPlacesCount} lugares visitados no mapa — escolha os preferidos em
                    &quot;Escrever avaliação&quot;.
                  </p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Memórias favoritas {favoriteMemories.length} de {memories.length} memórias
                </h3>
                {favoriteMemories.length === 0 ? (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Nenhuma memória marcada como favorita ainda.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {favoriteMemories.map((mem) => (
                      <li
                        key={mem.id}
                        className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/50 p-3 text-xs"
                      >
                        <p className="font-semibold text-[var(--text-primary)]">{mem.titulo}</p>
                        <p className="mt-0.5 text-[var(--text-secondary)]">{mem.texto}</p>
                        {mem.linkFotos && (
                          <a
                            href={mem.linkFotos}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--primary)] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            Abrir fotos
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Coluna direita */}
            <div className="lg:col-span-6 space-y-5">
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Atividades realizadas {doneActivities.length}
                </h3>
                {doneActivities.length === 0 ? (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Nenhuma atividade marcada como realizada ainda.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-[var(--border-subtle)] text-xs">
                    {doneActivities.map((act) => (
                      <li key={act.id} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          <Check className="h-3.5 w-3.5 text-[#2F7D4A]" aria-hidden="true" />
                          {act.titulo}
                        </span>
                        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                          {act.data
                            ? formatShortDate(act.data).replace(/\s+\d{4}$/, '')
                            : 'Sem data'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {skippedActivities.length > 0 && (
                  <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                    Ficaram de fora: {skippedActivities.map((a) => a.titulo).join(', ')}
                  </p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">Gastos finais</h3>
                <div className="mt-2 grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/45 p-3.5 text-xs">
                  <div>
                    <SectionLabel>Total gasto</SectionLabel>
                    <p className="mt-0.5 font-serif text-lg font-semibold text-[var(--text-primary)]">
                      {formatMoney(financeSummary.paidBRL, 'BRL')}
                    </p>
                  </div>
                  <div>
                    <SectionLabel>Orçamento</SectionLabel>
                    <p className="mt-0.5 font-serif text-lg font-semibold text-[var(--text-primary)]">
                      {financeSummary.hasBudget ? formatMoney(financeSummary.budgetBRL, 'BRL') : '—'}
                    </p>
                  </div>
                  <div>
                    <SectionLabel>Por dia</SectionLabel>
                    <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                      {financeSummary.perDayBRL !== null
                        ? formatMoney(financeSummary.perDayBRL, 'BRL')
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <SectionLabel>Por pessoa</SectionLabel>
                    <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                      {formatMoney(financeSummary.perPersonBRL, 'BRL')}
                    </p>
                  </div>
                </div>
                <Link
                  to={`/viagens/${trip.id}/financeiro`}
                  className="no-print mt-2 inline-block text-xs font-medium text-[var(--primary)] hover:underline"
                >
                  Ver o financeiro completo
                </Link>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Sub-aba 2: Memórias */}
      {subTab === 'memorias' && (
        <Card className="space-y-4">
          {sortedMemories.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-card)] px-6 py-10 text-center">
              <BookOpen className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Nenhuma memória registrada nesta viagem
              </h3>
              <p className="max-w-sm text-xs text-[var(--text-muted)]">
                Guarde histórias, comidas, pessoas marcantes e links opcionais dos álbuns de fotos.
              </p>
              <Button size="sm" onClick={() => setMemoryModal({ open: true, memory: null })}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Primeira memória
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedMemories.map((mem) => {
                const place = mem.placeId ? placeById.get(mem.placeId) : undefined;
                return (
                  <div
                    key={mem.id}
                    className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/40 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-[var(--text-muted)]">
                            {formatShortDate(mem.data)}
                          </span>
                          {mem.categoria && <Badge variant="neutral">{mem.categoria}</Badge>}
                          {mem.tags.map((tag) => (
                            <Badge key={tag} variant="planning">
                              #{tag}
                            </Badge>
                          ))}
                        </div>
                        <h3 className="font-serif text-base font-semibold text-[var(--text-primary)]">
                          {mem.titulo}
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void toggleMemoryFavorite(mem.id, !mem.favorita)}
                          aria-label={
                            mem.favorita
                              ? `Remover favorito ${mem.titulo}`
                              : `Favoritar ${mem.titulo}`
                          }
                          className="rounded-lg p-1.5 hover:bg-[var(--bg-card)] cursor-pointer"
                        >
                          <Star
                            className={cn(
                              'h-4 w-4',
                              mem.favorita
                                ? 'fill-[var(--accent-gold)] text-[var(--accent-gold)]'
                                : 'text-[var(--text-muted)]',
                            )}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setMemoryModal({ open: true, memory: mem })}
                          aria-label={`Editar ${mem.titulo}`}
                          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMemory(mem)}
                          aria-label={`Excluir ${mem.titulo}`}
                          className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="whitespace-pre-line text-sm text-[var(--text-secondary)] leading-relaxed">
                      {mem.texto}
                    </p>

                    {(place || mem.linkFotos) && (
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                        {place && (
                          <Link
                            to={`/explorar?placeId=${place.id}`}
                            className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                          >
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            {place.nome}
                          </Link>
                        )}
                        {mem.linkFotos && (
                          <a
                            href={mem.linkFotos}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            Abrir álbum de fotos
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Sub-aba 3: Linha do tempo */}
      {subTab === 'timeline' && (
        <Card className="space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
            Linha do tempo
          </h2>

          {timeline.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Adicione datas aos destinos, atividades ou registre memórias para ver a linha do
              tempo cronológica.
            </p>
          ) : (
            <ol className="relative ml-2 space-y-4 border-l border-[var(--border-card)] pl-5">
              {timeline.map((entry) => (
                <li key={entry.id} className="relative">
                  <span
                    className={cn(
                      'absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white',
                      entry.kind === 'memory'
                        ? 'bg-[var(--accent-gold)]'
                        : entry.kind === 'destination'
                          ? 'bg-[var(--primary)]'
                          : 'bg-[#2F7D4A]',
                    )}
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      {formatShortDate(entry.date)}
                    </span>
                    <Badge variant="neutral">
                      {entry.kind === 'memory'
                        ? 'Memória'
                        : entry.kind === 'destination'
                          ? 'Destino'
                          : 'Atividade'}
                    </Badge>
                    {entry.favorite && (
                      <Star className="h-3 w-3 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                    )}
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                    {entry.title}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{entry.subtitle}</p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      )}

      <MemoryModal
        open={memoryModal.open}
        memory={memoryModal.memory}
        defaultTripId={trip.id}
        trips={trips}
        places={places}
        onClose={() => setMemoryModal({ open: false, memory: null })}
      />

      <TripReviewModal
        open={reviewModalOpen}
        trip={trip}
        places={places}
        onClose={() => setReviewModalOpen(false)}
      />
    </div>
  );
}
