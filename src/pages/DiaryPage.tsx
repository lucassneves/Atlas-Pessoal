import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, ExternalLink, MapPin, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/db/database';
import {
  MEMORY_CATEGORIES,
  deleteMemory,
  restoreMemory,
  toggleMemoryFavorite,
} from '@/db/diaryActions';
import { MemoryModal } from '@/components/diary/MemoryModal';
import { EmptyState } from '@/components/layout/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Memory } from '@/types/models';
import { cn } from '@/utils/cn';
import { formatShortDate } from '@/utils/format';

export function DiaryPage() {
  const memories = useLiveQuery(() => db.memories.toArray(), [], []);
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const countries = useLiveQuery(() => db.countries.orderBy('nome').toArray(), [], []);
  const places = useLiveQuery(() => db.places.toArray(), [], []);
  const destinations = useLiveQuery(() => db.tripDestinations.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);

  const [tripFilter, setTripFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [groupBy, setGroupBy] = useState<'viagem' | 'ano' | 'lista'>('viagem');
  const [orderBy, setOrderBy] = useState<'desc' | 'asc' | 'titulo'>('desc');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [query, setQuery] = useState('');
  const [modalState, setModalState] = useState<{ open: boolean; memory?: Memory | null }>({
    open: false,
  });

  const tripById = useMemo(() => new Map(trips.map((t) => [t.id, t])), [trips]);
  const placeById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);

  const tripCountriesMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const d of destinations) {
      const city = cityById.get(d.cityId);
      if (!city) continue;
      const set = map.get(d.tripId) ?? new Set<string>();
      set.add(city.countryIso2);
      map.set(d.tripId, set);
    }
    return map;
  }, [destinations, cityById]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const m of memories) {
      for (const t of m.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [memories]);

  const filteredMemories = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR');
    const filtered = memories.filter((m) => {
      if (tripFilter && m.tripId !== tripFilter) return false;
      if (categoryFilter && m.categoria !== categoryFilter) return false;
      if (tagFilter && !m.tags.includes(tagFilter)) return false;
      if (onlyFavorites && !m.favorita) return false;

      if (countryFilter) {
        const placeIso = m.placeId ? placeById.get(m.placeId)?.countryIso2 : undefined;
        const tripIsos = m.tripId ? tripCountriesMap.get(m.tripId) : undefined;
        if (placeIso !== countryFilter && !tripIsos?.has(countryFilter)) {
          return false;
        }
      }

      if (!q) return true;
      return `${m.titulo} ${m.texto} ${m.tags.join(' ')}`
        .toLocaleLowerCase('pt-BR')
        .includes(q);
    });

    return filtered.sort((a, b) => {
      if (orderBy === 'titulo') return a.titulo.localeCompare(b.titulo, 'pt-BR');
      if (orderBy === 'asc') return a.data.localeCompare(b.data);
      return b.data.localeCompare(a.data) || b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    memories,
    tripFilter,
    categoryFilter,
    tagFilter,
    onlyFavorites,
    countryFilter,
    query,
    orderBy,
    placeById,
    tripCountriesMap,
  ]);

  const groupedSections = useMemo(() => {
    if (groupBy === 'lista') {
      return [{ key: 'all', title: '', tripId: undefined as string | undefined, items: filteredMemories }];
    }

    const map = new Map<
      string,
      { key: string; title: string; tripId?: string; items: Memory[] }
    >();

    for (const mem of filteredMemories) {
      let key: string;
      let title: string;
      let tripId: string | undefined;

      if (groupBy === 'ano') {
        key = mem.data.slice(0, 4) || 'sem-ano';
        title = key;
      } else {
        const trip = mem.tripId ? tripById.get(mem.tripId) : undefined;
        key = trip ? trip.id : '__avulso__';
        title = trip ? trip.nome : 'Memórias sem viagem';
        tripId = trip?.id;
      }

      const current = map.get(key) ?? { key, title, tripId, items: [] };
      current.items.push(mem);
      map.set(key, current);
    }

    return Array.from(map.values());
  }, [filteredMemories, groupBy, tripById]);

  const handleDelete = async (mem: Memory) => {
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
    <div className="space-y-6">
      <PageHeader
        title="Diário de viagem"
        subtitle="O registro do que foi vivido — memórias com texto, lugar, data e link opcional de fotos."
        action={
          <Button onClick={() => setModalState({ open: true, memory: null })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova memória
          </Button>
        }
      />

      {/* Filtros */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <label className="block">
            <SectionLabel className="mb-1">Viagem</SectionLabel>
            <select
              aria-label="Filtrar diário por viagem"
              value={tripFilter}
              onChange={(e) => setTripFilter(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
            >
              <option value="">Todas</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <SectionLabel className="mb-1">País</SectionLabel>
            <select
              aria-label="Filtrar diário por país"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
            >
              <option value="">Todos</option>
              {countries.map((c) => (
                <option key={c.iso2} value={c.iso2}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Categoria</SectionLabel>
            <select
              aria-label="Filtrar diário por categoria"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
            >
              <option value="">Todas</option>
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Tag</SectionLabel>
            <select
              aria-label="Filtrar diário por tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
            >
              <option value="">Todas</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  #{t}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Agrupar por</SectionLabel>
            <select
              aria-label="Agrupar memórias por"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as 'viagem' | 'ano' | 'lista')}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
            >
              <option value="viagem">Viagem</option>
              <option value="ano">Ano</option>
              <option value="lista">Sem agrupamento</option>
            </select>
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Ordem</SectionLabel>
            <select
              aria-label="Ordenar memórias"
              value={orderBy}
              onChange={(e) => setOrderBy(e.target.value as 'desc' | 'asc' | 'titulo')}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
            >
              <option value="desc">Data da memória (recente)</option>
              <option value="asc">Data da memória (antiga)</option>
              <option value="titulo">Título A–Z</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="relative w-full sm:w-72">
            <span className="sr-only">Buscar no texto</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar no texto…"
              className="w-full rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] py-1.5 pr-3 pl-8 text-xs"
            />
          </label>

          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={onlyFavorites}
              onChange={(e) => setOnlyFavorites(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            Só favoritas
          </label>
        </div>
      </div>

      {filteredMemories.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="O diário está em branco"
          description="Guarde o que você viveu: um momento, uma comida, uma pessoa. Lugar e link de fotos são opcionais."
          action={
            <Button onClick={() => setModalState({ open: true, memory: null })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Primeira memória
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {groupedSections.map((section) => (
            <Card key={section.key} className="p-0 overflow-hidden">
              {groupBy !== 'lista' && (
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-2.5">
                  {section.tripId ? (
                    <Link
                      to={`/viagens/${section.tripId}/diario`}
                      className="font-serif text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
                    >
                      {section.title}
                    </Link>
                  ) : (
                    <h2 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
                      {section.title}
                    </h2>
                  )}
                  <span className="text-xs text-[var(--text-muted)]">{section.items.length}</span>
                </div>
              )}

              <ul className="divide-y divide-[var(--border-subtle)]">
                {section.items.map((mem) => {
                  const place = mem.placeId ? placeById.get(mem.placeId) : undefined;
                  return (
                    <li key={mem.id} className="space-y-2 px-5 py-4">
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
                            className="rounded-lg p-1.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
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
                            onClick={() => setModalState({ open: true, memory: mem })}
                            aria-label={`Editar ${mem.titulo}`}
                            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(mem)}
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
                              Abrir fotos
                            </a>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <MemoryModal
        open={modalState.open}
        memory={modalState.memory}
        trips={trips}
        places={places}
        onClose={() => setModalState({ open: false, memory: null })}
      />
    </div>
  );
}
