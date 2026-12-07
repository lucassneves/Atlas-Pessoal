import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { COUNTRY_STATUS_META, promoteCitiesToVisited } from '@/db/atlasActions';
import {
  deleteTripDestination,
  reorderTripDestination,
  restoreTripDestination,
} from '@/db/tripActions';
import { EmptyState } from '@/components/layout/EmptyState';
import { DestinationModal } from '@/components/trips/DestinationModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { City, Country, TripDestination, TripStatus } from '@/types/models';
import { formatPeriodWithoutDuration } from '@/utils/format';

interface TripDestinationsTabProps {
  tripId: string;
  tripStatus?: TripStatus;
  destinations: TripDestination[];
  cities: City[];
  countries: Country[];
}

export function TripDestinationsTab({
  tripId,
  tripStatus,
  destinations,
  cities,
  countries,
}: TripDestinationsTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDest, setEditingDest] = useState<TripDestination | null>(null);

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

  const unsyncedCompletedCities = useMemo(() => {
    if (tripStatus !== 'concluida') return [];
    return destinations
      .map((d) => cityById.get(d.cityId))
      .filter(
        (c): c is City =>
          Boolean(c) && (c!.status === 'nao_visitado' || c!.status === 'desejo'),
      );
  }, [tripStatus, destinations, cityById]);

  const handleSyncCities = async () => {
    const count = await promoteCitiesToVisited(destinations.map((d) => d.cityId));
    if (count > 0) {
      toast.success(
        `${count} ${count === 1 ? 'cidade marcada como visitada' : 'cidades marcadas como visitadas'} no atlas.`,
      );
    } else {
      toast.info('Todas as cidades desta viagem já estão atualizadas no atlas.');
    }
  };

  const handleDelete = async (dest: TripDestination) => {
    const cityName = cityById.get(dest.cityId)?.nome ?? 'Destino';
    const removed = await deleteTripDestination(dest.id);
    if (!removed) return;

    toast(`${cityName} removido dos destinos.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreTripDestination(removed);
        },
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
            Destinos da viagem
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Países e cidades são cadastros únicos; a mesma cidade pode aparecer em várias viagens
            sem ser duplicada.
          </p>
        </div>

        <Button
          onClick={() => {
            setEditingDest(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Adicionar destino
        </Button>
      </div>

      {unsyncedCompletedCities.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--bg-subtle)] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">
              {unsyncedCompletedCities.length}{' '}
              {unsyncedCompletedCities.length === 1
                ? 'cidade desta viagem concluída ainda não está marcada'
                : 'cidades desta viagem concluída ainda não estão marcadas'}
            </strong>{' '}
            como visitada no seu atlas.
          </p>
          <Button variant="secondary" size="sm" onClick={() => void handleSyncCities()}>
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Sincronizar cidades no atlas
          </Button>
        </div>
      )}

      {destinations.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-5 w-5" />}
          title="Nenhum destino adicionado"
          description="Adicione as cidades ou regiões que fazem parte do percurso desta viagem."
          action={
            <Button
              onClick={() => {
                setEditingDest(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Adicionar o primeiro destino
            </Button>
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <ol className="divide-y divide-[var(--border-subtle)]">
            {destinations.map((dest, index) => {
              const city = cityById.get(dest.cityId);
              const country = city ? countryByIso2.get(city.countryIso2) : undefined;
              const nightsLabel =
                dest.noites !== undefined
                  ? ` · ${dest.noites} ${dest.noites === 1 ? 'noite' : 'noites'}`
                  : '';

              return (
                <li
                  key={dest.id}
                  className="flex items-start justify-between gap-3 px-5 py-4 transition hover:bg-[var(--bg-subtle)]"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary)]/15 text-xs font-semibold text-[var(--primary)]">
                      {dest.ordem}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-serif text-base font-semibold text-[var(--text-primary)]">
                          {city?.nome ?? dest.cityId}
                          {country ? `, ${country.nome}` : ''}
                        </p>
                        {city && city.status !== 'nao_visitado' && (
                          <Badge
                            variant={
                              city.status === 'visitado' || city.status === 'explorado'
                                ? 'done'
                                : 'reserved'
                            }
                          >
                            {COUNTRY_STATUS_META[city.status].shortLabel}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {dest.inicio && dest.fim
                          ? `${formatPeriodWithoutDuration(dest.inicio, dest.fim)}${nightsLabel}`
                          : `Datas a definir${nightsLabel}`}
                      </p>
                      {dest.nota && (
                        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{dest.nota}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => void reorderTripDestination(tripId, dest.id, 'up')}
                      aria-label={`Mover ${city?.nome ?? 'destino'} para cima`}
                      title="Subir"
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={index === destinations.length - 1}
                      onClick={() => void reorderTripDestination(tripId, dest.id, 'down')}
                      aria-label={`Mover ${city?.nome ?? 'destino'} para baixo`}
                      title="Descer"
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDest(dest);
                        setModalOpen(true);
                      }}
                      aria-label={`Editar ${city?.nome ?? 'destino'}`}
                      title="Editar"
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(dest)}
                      aria-label={`Excluir ${city?.nome ?? 'destino'}`}
                      title="Excluir"
                      className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      <DestinationModal
        open={modalOpen}
        tripId={tripId}
        destination={editingDest}
        cities={cities}
        countries={countries}
        onClose={() => {
          setModalOpen(false);
          setEditingDest(null);
        }}
      />
    </div>
  );
}
