import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BOOKING_STATUS_BADGE,
  BOOKING_STATUS_LABELS,
  calculateLodgingNights,
  calculateUncoveredTripNights,
  deleteLodging,
  restoreLodging,
} from '@/db/bookingActions';
import { EmptyState } from '@/components/layout/EmptyState';
import { LodgingFormModal } from '@/components/trips/LodgingFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { City, Lodging, Trip } from '@/types/models';
import { formatMoney, formatShortDate } from '@/utils/format';

interface TripLodgingTabProps {
  trip: Trip;
  lodgings: Lodging[];
  cities: City[];
  tripCityIds?: string[];
}

function formatNightLabel(isoDate: string): string {
  const dt = DateTime.fromISO(isoDate).setLocale('pt-BR');
  if (!dt.isValid) return isoDate;
  const month = dt.toFormat('LLL').replace('.', '').toLowerCase();
  return `${dt.day} ${month}`;
}

function formatLodgingTimestamp(iso: string): string {
  const datePart = formatShortDate(iso.slice(0, 10));
  if (!iso.includes('T')) return datePart;
  return `${datePart} ${iso.slice(11, 16)}`;
}

export function TripLodgingTab({
  trip,
  lodgings,
  cities,
  tripCityIds = [],
}: TripLodgingTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLodging, setEditingLodging] = useState<Lodging | null>(null);

  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    for (const c of cities) map.set(c.id, c);
    return map;
  }, [cities]);

  const sortedLodgings = useMemo(
    () => [...lodgings].sort((a, b) => a.checkIn.localeCompare(b.checkIn)),
    [lodgings],
  );

  const totalTripNights = useMemo(() => {
    if (!trip.inicio || !trip.fim) return 0;
    return calculateLodgingNights(trip.inicio, trip.fim);
  }, [trip.inicio, trip.fim]);

  const uncoveredNights = useMemo(
    () => calculateUncoveredTripNights(trip, lodgings),
    [trip, lodgings],
  );

  const handleDelete = async (lodging: Lodging) => {
    const snapshot = await deleteLodging(lodging.id);
    if (!snapshot) return;
    toast(`Hospedagem "${lodging.nome}" removida.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreLodging(snapshot);
        },
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
            Hospedagem
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Estadias da viagem. Cada hospedagem gera check-in, check-out e &quot;Dormir:&quot; no
            roteiro dia a dia.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => {
            setEditingLodging(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Nova hospedagem
        </Button>
      </div>

      {/* Cobertura de noites */}
      {totalTripNights > 0 && (
        <div>
          {uncoveredNights.length > 0 ? (
            <div className="flex items-start gap-2 rounded-xl border border-[var(--chip-alert-fg)]/25 bg-[var(--chip-alert-bg)]/45 px-4 py-2.5 text-xs text-[var(--chip-alert-fg)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                <strong>
                  {uncoveredNights.length}{' '}
                  {uncoveredNights.length === 1
                    ? 'noite sem hospedagem registrada'
                    : 'noites sem hospedagem registrada'}
                  :
                </strong>{' '}
                {uncoveredNights.map(formatNightLabel).join(', ')}
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--primary)]/25 bg-[var(--bg-subtle)] px-4 py-2.5 text-xs text-[var(--primary)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <p>Todas as {totalTripNights} noites da viagem estão cobertas por hospedagem.</p>
            </div>
          )}
        </div>
      )}

      {sortedLodgings.length === 0 ? (
        <EmptyState
          icon={<BedDouble className="h-5 w-5" />}
          title="Nenhuma hospedagem cadastrada"
          description="Adicione hotéis, hostels ou apartamentos com datas de check-in/out e código de reserva."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditingLodging(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Adicionar primeira hospedagem
            </Button>
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="divide-y divide-[var(--border-subtle)]">
            {sortedLodgings.map((lodg) => {
              const cityName = lodg.cityId ? cityById.get(lodg.cityId)?.nome : undefined;
              const nights = calculateLodgingNights(lodg.checkIn, lodg.checkOut);
              const metaParts = [lodg.tipo || 'Hospedagem', cityName, lodg.endereco].filter(
                Boolean,
              );

              return (
                <div
                  key={lodg.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 rounded-xl bg-[var(--bg-subtle)] p-2">
                      <BedDouble className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                    </div>

                    <div className="space-y-1.5 text-xs min-w-0">
                      <p className="font-semibold text-sm text-[var(--text-primary)]">{lodg.nome}</p>
                      {metaParts.length > 0 && (
                        <p className="text-[var(--text-secondary)]">{metaParts.join(' · ')}</p>
                      )}
                      <p className="text-[var(--text-secondary)]">
                        {formatLodgingTimestamp(lodg.checkIn)} →{' '}
                        {formatLodgingTimestamp(lodg.checkOut)} ·{' '}
                        <strong>
                          {nights} {nights === 1 ? 'noite' : 'noites'}
                        </strong>
                        {lodg.hospedes
                          ? ` · ${lodg.hospedes} ${lodg.hospedes === 1 ? 'hóspede' : 'hóspedes'}`
                          : ''}
                      </p>

                      {(lodg.comodidades?.length || lodg.seguranca) && (
                        <div className="flex flex-wrap items-center gap-2 text-[var(--text-muted)]">
                          {lodg.comodidades?.map((item) => (
                            <Badge key={item} variant="neutral">
                              {item}
                            </Badge>
                          ))}
                          {lodg.seguranca && <span>segurança: {lodg.seguranca}</span>}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-[var(--text-muted)]">
                        {lodg.codigo && (
                          <span>
                            Código{' '}
                            <strong className="font-mono text-[var(--text-primary)]">
                              {lodg.codigo}
                            </strong>
                          </span>
                        )}
                        {lodg.valor && (
                          <span>
                            Valor:{' '}
                            <strong className="text-[var(--text-primary)]">
                              {formatMoney(lodg.valor.valor, lodg.valor.moeda)}
                            </strong>
                          </span>
                        )}
                        {typeof lodg.lat === 'number' && typeof lodg.lon === 'number' && (
                          <Link
                            to={`/explorar?lat=${lodg.lat}&lon=${lodg.lon}&label=${encodeURIComponent(
                              lodg.nome,
                            )}`}
                            className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                          >
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            ver no mapa
                          </Link>
                        )}
                        {lodg.link && (
                          <a
                            href={lodg.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            link da reserva
                          </a>
                        )}
                      </div>

                      {lodg.pros && (
                        <p className="text-[11px] text-[var(--primary)]">+ {lodg.pros}</p>
                      )}
                      {lodg.contras && (
                        <p className="text-[11px] text-[var(--text-muted)]">- {lodg.contras}</p>
                      )}
                      {lodg.observacoes && (
                        <p className="text-[11px] text-[var(--text-muted)]">{lodg.observacoes}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                    <Badge variant={BOOKING_STATUS_BADGE[lodg.situacao]}>
                      {BOOKING_STATUS_LABELS[lodg.situacao]}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLodging(lodg);
                        setModalOpen(true);
                      }}
                      aria-label={`Editar ${lodg.nome}`}
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(lodg)}
                      aria-label={`Excluir ${lodg.nome}`}
                      className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <LodgingFormModal
        open={modalOpen}
        tripId={trip.id}
        lodging={editingLodging}
        tripInicio={trip.inicio}
        tripFim={trip.fim}
        cities={cities}
        tripCityIds={tripCityIds}
        onClose={() => {
          setModalOpen(false);
          setEditingLodging(null);
        }}
      />
    </div>
  );
}
