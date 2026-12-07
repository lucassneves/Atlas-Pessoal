import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Pencil, Plus, Route, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  PLACE_CATEGORY_LABELS,
  PLACE_PRIORITY_LABELS,
  PLACE_STATUS_LABELS,
  deletePlace,
  restorePlace,
} from '@/db/placeActivityActions';
import { EmptyState } from '@/components/layout/EmptyState';
import { PlaceFormModal } from '@/components/places/PlaceFormModal';
import { PlacePinBadge } from '@/components/places/PlacePinBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type {
  Activity,
  City,
  Country,
  Place,
  PlaceCategory,
  Trip,
  TripDestination,
} from '@/types/models';
import { formatShortDate } from '@/utils/format';

interface TripPlacesTabProps {
  trip: Trip;
  places: Place[];
  activities: Activity[];
  cities: City[];
  countries: Country[];
  trips: Trip[];
  destinations: TripDestination[];
}

export function TripPlacesTab({
  trip,
  places,
  activities,
  cities,
  countries,
  trips,
  destinations,
}: TripPlacesTabProps) {
  const navigate = useNavigate();
  const [editingPlace, setEditingPlace] = useState<Place | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | ''>('');
  const [groupFilter, setGroupFilter] = useState('');
  const [groupBy, setGroupBy] = useState<'cidade' | 'categoria' | 'grupo'>('cidade');

  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    for (const c of cities) map.set(c.id, c);
    return map;
  }, [cities]);

  const countryByIso2 = useMemo(() => {
    const map = new Map<string, Country>();
    for (const c of countries) map.set(c.iso2, c);
    return map;
  }, [countries]);

  const activityById = useMemo(() => {
    const map = new Map<string, Activity>();
    for (const a of activities) map.set(a.id, a);
    return map;
  }, [activities]);

  const summary = useMemo(() => {
    const visible = places.filter((p) => !p.isCasa);
    const inPlan = visible.filter((p) => p.situacao === 'planejada' || p.situacao === 'reservada').length;
    const wish = visible.filter((p) => p.situacao === 'quero_conhecer').length;
    const visited = visible.filter((p) => p.situacao === 'visitado').length;
    return { total: visible.length, inPlan, wish, visited, items: visible };
  }, [places]);

  const availableGroups = useMemo(() => {
    const unique = new Set<string>();
    for (const p of summary.items) {
      const clean = p.grupo?.trim();
      if (clean) unique.add(clean);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [summary.items]);

  const filteredItems = useMemo(() => {
    return summary.items.filter((p) => {
      if (categoryFilter && p.categoria !== categoryFilter) return false;
      if (groupFilter === '__sem_grupo__' && p.grupo?.trim()) return false;
      if (groupFilter && groupFilter !== '__sem_grupo__' && (p.grupo ?? '').trim() !== groupFilter) {
        return false;
      }
      return true;
    });
  }, [summary.items, categoryFilter, groupFilter]);

  const groupedPlaces = useMemo(() => {
    const groups = new Map<string, { label: string; category?: PlaceCategory; items: Place[] }>();
    for (const p of filteredItems) {
      let key: string;
      let label: string;
      let category: PlaceCategory | undefined;

      if (groupBy === 'categoria') {
        key = `cat-${p.categoria}`;
        label = PLACE_CATEGORY_LABELS[p.categoria];
        category = p.categoria;
      } else if (groupBy === 'grupo') {
        const cleanGroup = p.grupo?.trim();
        key = cleanGroup ? `grp-${cleanGroup}` : '__sem_grupo__';
        label = cleanGroup || 'Sem coleção definida';
      } else {
        const city = p.cityId ? cityById.get(p.cityId) : undefined;
        const country = countryByIso2.get(p.countryIso2);
        key = p.cityId ?? `country-${p.countryIso2}`;
        label = city
          ? `${city.nome}${country ? `, ${country.nome}` : ''}`
          : country?.nome ?? 'Sem cidade definida';
      }

      const current = groups.get(key) ?? { label, category, items: [] };
      current.items.push(p);
      groups.set(key, current);
    }
    return Array.from(groups.values());
  }, [filteredItems, groupBy, cityById, countryByIso2]);

  const handleDelete = async (place: Place) => {
    const snapshot = await deletePlace(place.id);
    if (!snapshot) return;
    toast(`Lugar "${place.nome}" removido.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restorePlace(snapshot);
        },
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
            Lugares no mapa
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {summary.total} {summary.total === 1 ? 'lugar' : 'lugares'} · {summary.inPlan} no
            plano · {summary.wish} quero conhecer · {summary.visited}{' '}
            {summary.visited === 1 ? 'visitado' : 'visitados'}. Para levá-los ao roteiro dia a dia,
            use &quot;Dos lugares marcados&quot; na aba{' '}
            <Link
              to={`/viagens/${trip.id}/roteiro`}
              className="font-medium text-[var(--primary)] hover:underline"
            >
              Roteiro
            </Link>
            .
          </p>
        </div>

        <Button onClick={() => navigate(`/explorar?tripId=${trip.id}`)}>
          <MapPin className="h-4 w-4" aria-hidden="true" />
          Abrir no mapa e marcar
        </Button>
      </div>

      {summary.items.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-5 w-5" />}
          title="Nenhum lugar marcado para esta viagem"
          description="Abra o Explorar mapa 3D para buscar atrações ou clicar em pontos do destino e marcá-los aqui."
          action={
            <Button onClick={() => navigate(`/explorar?tripId=${trip.id}`)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Marcar no mapa 3D
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar lugares por categoria"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as PlaceCategory | '')}
              className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
            >
              <option value="">Todas as categorias</option>
              {(Object.entries(PLACE_CATEGORY_LABELS) as [PlaceCategory, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ),
              )}
            </select>

            <select
              aria-label="Filtrar lugares por coleção"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
            >
              <option value="">Todas as coleções</option>
              <option value="__sem_grupo__">Sem coleção</option>
              {availableGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <select
              aria-label="Agrupar lugares por"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as 'cidade' | 'categoria' | 'grupo')}
              className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
            >
              <option value="cidade">Agrupar por cidade</option>
              <option value="categoria">Agrupar por categoria</option>
              <option value="grupo">Agrupar por coleção</option>
            </select>

            {(categoryFilter || groupFilter) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('');
                  setGroupFilter('');
                }}
                className="text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>

          {groupedPlaces.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Nenhum lugar corresponde aos filtros selecionados.
            </p>
          ) : (
            groupedPlaces.map((group) => (
              <Card key={group.label} className="p-0 overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-2.5">
                  <h3 className="flex items-center gap-2 font-serif text-sm font-semibold text-[var(--text-primary)]">
                    {group.category && <PlacePinBadge categoria={group.category} size="xs" />}
                    {group.label}
                  </h3>
                  <span className="text-xs text-[var(--text-muted)]">{group.items.length}</span>
                </div>

                <ul className="divide-y divide-[var(--border-subtle)]">
                  {group.items.map((place) => {
                    const linkedAct = place.activityId
                      ? activityById.get(place.activityId)
                      : undefined;

                    return (
                      <li
                        key={place.id}
                        className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-[var(--bg-subtle)]"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <PlacePinBadge place={place} size="sm" className="mt-0.5" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                to={`/explorar?placeId=${place.id}`}
                                className="font-semibold text-sm text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
                              >
                                {place.nome}
                              </Link>
                              {place.grupo && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                  <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                                  {place.grupo}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--text-muted)]">
                              {PLACE_CATEGORY_LABELS[place.categoria]}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {PLACE_STATUS_LABELS[place.situacao]} ·{' '}
                              {PLACE_PRIORITY_LABELS[place.prioridade]}
                            </p>
                            {linkedAct && (
                              <Link
                                to={`/viagens/${trip.id}/roteiro`}
                                className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--primary)] hover:underline"
                              >
                                <Route className="h-3 w-3" aria-hidden="true" />
                                no roteiro:{' '}
                                {linkedAct.data ? formatShortDate(linkedAct.data) : 'Sem data'}
                              </Link>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPlace(place);
                              setModalOpen(true);
                            }}
                            aria-label={`Editar ${place.nome}`}
                            title="Editar"
                            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(place)}
                            aria-label={`Excluir ${place.nome}`}
                            title="Excluir"
                            className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ))
          )}
        </div>
      )}

      <PlaceFormModal
        open={modalOpen}
        place={editingPlace}
        existingGroups={availableGroups}
        countries={countries}
        cities={cities}
        trips={trips}
        destinations={destinations}
        activities={activities}
        onClose={() => {
          setModalOpen(false);
          setEditingPlace(null);
        }}
      />
    </div>
  );
}
