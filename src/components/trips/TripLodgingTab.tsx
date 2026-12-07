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
  Route,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BOOKING_STATUS_BADGE,
  BOOKING_STATUS_LABELS,
  TRANSPORT_TYPE_LABELS,
  analyzeTripNightCoverage,
  calculateLodgingNights,
  deleteLodging,
  removeTransitNight,
  restoreLodging,
  restoreTransitNight,
} from '@/db/bookingActions';
import { EmptyState } from '@/components/layout/EmptyState';
import { LodgingFormModal } from '@/components/trips/LodgingFormModal';
import { TransitNightModal } from '@/components/trips/TransitNightModal';
import { TransportTypeIcon } from '@/components/trips/TransportTypeIcon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { City, Lodging, TransitNight, TransportLeg, Trip } from '@/types/models';
import { formatMoney, formatShortDate } from '@/utils/format';

interface TripLodgingTabProps {
  trip: Trip;
  lodgings: Lodging[];
  transportLegs?: TransportLeg[];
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

function formatNextDayLabel(isoDate: string): string {
  const next = DateTime.fromISO(isoDate).plus({ days: 1 }).toISODate();
  return next ? formatNightLabel(next) : isoDate;
}

type TransitDisplayItem =
  | {
      dateISO: string;
      source: 'transporte';
      meio: TransitNight['meio'];
      label: string;
    }
  | {
      dateISO: string;
      source: 'manual';
      meio: TransitNight['meio'];
      label: string;
      manualEntry: TransitNight;
    };

export function TripLodgingTab({
  trip,
  lodgings,
  transportLegs = [],
  cities,
  tripCityIds = [],
}: TripLodgingTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLodging, setEditingLodging] = useState<Lodging | null>(null);
  const [transitModalOpen, setTransitModalOpen] = useState(false);
  const [transitInitialDate, setTransitInitialDate] = useState<string | undefined>();
  const [editingTransit, setEditingTransit] = useState<TransitNight | null>(null);

  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    for (const c of cities) map.set(c.id, c);
    return map;
  }, [cities]);

  const sortedLodgings = useMemo(
    () => [...lodgings].sort((a, b) => a.checkIn.localeCompare(b.checkIn)),
    [lodgings],
  );

  const coverage = useMemo(
    () => analyzeTripNightCoverage(trip, lodgings, transportLegs),
    [trip, lodgings, transportLegs],
  );

  const totalTripNights = coverage.totalNights;
  const uncoveredNights = coverage.uncoveredNights;

  const transitItems = useMemo<TransitDisplayItem[]>(() => {
    const autoItems: TransitDisplayItem[] = coverage.transitNights
      .filter((t) => t.source === 'transporte')
      .map((t) => ({
        dateISO: t.dateISO,
        source: 'transporte',
        meio: t.meio,
        label: t.label,
      }));
    const manualItems: TransitDisplayItem[] = (trip.noitesEmTransito ?? []).map((entry) => ({
      dateISO: entry.data,
      source: 'manual',
      meio: entry.meio,
      label: entry.nota || 'Noite em deslocamento',
      manualEntry: entry,
    }));

    return [...autoItems, ...manualItems].sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  }, [coverage.transitNights, trip.noitesEmTransito]);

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

  const handleDeleteTransit = async (entry: TransitNight) => {
    const removed = await removeTransitNight(trip.id, entry.data);
    if (!removed) return;
    toast(`Noite em trânsito (${formatNightLabel(entry.data)}) removida.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreTransitNight(trip.id, removed);
        },
      },
    });
  };

  const openNewTransitModal = (dateISO?: string) => {
    setEditingTransit(null);
    setTransitInitialDate(dateISO);
    setTransitModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
            Hospedagem
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Estadias e noites em trânsito da viagem. Cada hospedagem gera check-in, check-out e
            &quot;Dormir:&quot; no roteiro dia a dia; trechos noturnos de Transporte também cobrem
            noites automaticamente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => openNewTransitModal(uncoveredNights[0])}
          >
            <Route className="h-3.5 w-3.5" aria-hidden="true" />
            Noite em trânsito
          </Button>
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
      </div>

      {/* Cobertura de noites */}
      {totalTripNights > 0 && (
        <div>
          {uncoveredNights.length > 0 ? (
            <div className="flex items-start gap-2 rounded-xl border border-[var(--chip-alert-fg)]/25 bg-[var(--chip-alert-bg)]/45 px-4 py-2.5 text-xs text-[var(--chip-alert-fg)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1.5">
                <p>
                  <strong>
                    {uncoveredNights.length}{' '}
                    {uncoveredNights.length === 1
                      ? 'noite sem hospedagem ou trânsito registrado'
                      : 'noites sem hospedagem ou trânsito registrado'}
                    :
                  </strong>{' '}
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {uncoveredNights.map((nightISO) => (
                      <button
                        key={nightISO}
                        type="button"
                        onClick={() => openNewTransitModal(nightISO)}
                        title="Clique para marcar esta noite em trânsito"
                        aria-label={`Marcar ${formatNightLabel(nightISO)} em trânsito`}
                        className="rounded-md border border-[var(--chip-alert-fg)]/30 bg-[var(--bg-card-solid)]/80 px-1.5 py-0.5 font-medium text-[var(--chip-alert-fg)] hover:bg-[var(--bg-card-solid)] cursor-pointer"
                      >
                        {formatNightLabel(nightISO)}
                      </button>
                    ))}
                  </span>
                </p>
                {coverage.transitNights.length > 0 && (
                  <p className="text-[11px] opacity-90">
                    Cobertura atual: {coverage.lodgingNights.length} em hospedagem ·{' '}
                    {coverage.transitNights.length} em trânsito · {uncoveredNights.length} sem
                    registro. Clique em uma data acima para marcá-la em trânsito.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--primary)]/25 bg-[var(--bg-subtle)] px-4 py-2.5 text-xs text-[var(--primary)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                {coverage.transitNights.length > 0
                  ? `Todas as ${totalTripNights} noites da viagem estão cobertas (${coverage.lodgingNights.length} em hospedagem e ${coverage.transitNights.length} em trânsito).`
                  : `Todas as ${totalTripNights} noites da viagem estão cobertas por hospedagem.`}
              </p>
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

      {/* Noites em trânsito */}
      {transitItems.length > 0 && (
        <Card className="p-0 overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3">
            <h3 className="font-serif text-base font-semibold text-[var(--text-primary)]">
              Noites em trânsito ({transitItems.length})
            </h3>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {transitItems.map((item) => (
              <div
                key={`${item.source}-${item.dateISO}`}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 rounded-xl bg-[var(--bg-subtle)] p-2">
                    <TransportTypeIcon tipo={item.meio} />
                  </div>
                  <div className="space-y-0.5 text-xs min-w-0">
                    <p className="font-semibold text-sm text-[var(--text-primary)]">
                      Noite de {formatNightLabel(item.dateISO)} →{' '}
                      {formatNextDayLabel(item.dateISO)} · {TRANSPORT_TYPE_LABELS[item.meio]}
                    </p>
                    <p className="text-[var(--text-secondary)]">{item.label}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                  {item.source === 'transporte' ? (
                    <>
                      <Badge variant="neutral">Via Transporte</Badge>
                      <Link
                        to={`/viagens/${trip.id}/transporte`}
                        className="text-xs font-medium text-[var(--primary)] hover:underline"
                      >
                        Ver trecho
                      </Link>
                    </>
                  ) : (
                    <>
                      <Badge variant="planning">Manual</Badge>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTransit(item.manualEntry);
                          setTransitInitialDate(undefined);
                          setTransitModalOpen(true);
                        }}
                        aria-label={`Editar noite em trânsito ${formatNightLabel(item.dateISO)}`}
                        className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTransit(item.manualEntry)}
                        aria-label={`Excluir noite em trânsito ${formatNightLabel(item.dateISO)}`}
                        className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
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

      <TransitNightModal
        open={transitModalOpen}
        tripId={trip.id}
        tripInicio={trip.inicio}
        tripFim={trip.fim}
        initialDate={transitInitialDate}
        editingEntry={editingTransit}
        onClose={() => {
          setTransitModalOpen(false);
          setTransitInitialDate(undefined);
          setEditingTransit(null);
        }}
      />
    </div>
  );
}
