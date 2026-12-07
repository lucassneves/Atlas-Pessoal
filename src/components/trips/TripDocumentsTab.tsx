import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  TRAVEL_DOC_STATUS_BADGE,
  TRAVEL_DOC_STATUS_LABELS,
  TRAVEL_DOC_TYPE_LABELS,
  deleteTravelDoc,
  evaluateTravelDocAlerts,
  restoreTravelDoc,
  updateTravelDocStatus,
} from '@/db/documentActions';
import { VisaRuleModal } from '@/components/atlas/VisaRuleModal';
import { TravelDocModal } from '@/components/documents/TravelDocModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type {
  City,
  Country,
  TravelDoc,
  Trip,
  TripDestination,
} from '@/types/models';
import { cn } from '@/utils/cn';
import { formatMoney, formatShortDate } from '@/utils/format';

interface TripDocumentsTabProps {
  trip: Trip;
  trips: Trip[];
  destinations: TripDestination[];
  cities: City[];
  countries: Country[];
  allDocs: TravelDoc[];
}

export function TripDocumentsTab({
  trip,
  trips,
  destinations,
  cities,
  countries,
  allDocs,
}: TripDocumentsTabProps) {
  const [visaCountry, setVisaCountry] = useState<Country | null>(null);
  const [docModalState, setDocModalState] = useState<{
    open: boolean;
    doc?: TravelDoc | null;
  }>({ open: false });

  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);
  const countryByIso2 = useMemo(() => new Map(countries.map((c) => [c.iso2, c])), [countries]);

  const tripCountries = useMemo(() => {
    const seen = new Set<string>();
    const ordered: Country[] = [];
    for (const dest of destinations) {
      const city = cityById.get(dest.cityId);
      if (!city) continue;
      if (seen.has(city.countryIso2)) continue;
      seen.add(city.countryIso2);
      const country = countryByIso2.get(city.countryIso2);
      if (country) ordered.push(country);
    }
    return ordered;
  }, [destinations, cityById, countryByIso2]);

  const tripDocs = useMemo(
    () =>
      allDocs
        .filter((d) => d.escopo === 'viagem' && d.tripId === trip.id)
        .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')),
    [allDocs, trip.id],
  );

  const personalDocs = useMemo(
    () =>
      allDocs
        .filter((d) => d.escopo === 'pessoal')
        .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')),
    [allDocs],
  );

  const handleDeleteDoc = async (doc: TravelDoc) => {
    const snapshot = await deleteTravelDoc(doc.id);
    if (!snapshot) return;
    toast(`Documento "${doc.descricao}" removido.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreTravelDoc(snapshot);
        },
      },
    });
  };

  const handleMarkObtained = async (doc: TravelDoc) => {
    await updateTravelDocStatus(doc.id, 'obtido');
    toast.success(`"${doc.descricao}" marcado como Obtido.`);
  };

  return (
    <div className="space-y-6">
      {/* Visto e entrada nos países */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
          <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
            Visto e entrada nos países
          </h2>
        </div>

        {tripCountries.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Adicione destinos na aba Destinos para acompanhar as regras de entrada de cada país.
          </p>
        ) : (
          <div className="space-y-3">
            {tripCountries.map((country) => {
              const rule = country.visaBR;
              const isBrazil = country.iso2 === 'BR';

              return (
                <div
                  key={country.iso2}
                  className={cn(
                    'flex flex-col gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/55 p-4 sm:flex-row sm:items-start sm:justify-between border-l-4',
                    rule || isBrazil
                      ? 'border-l-[#2F7D4A]'
                      : 'border-l-[var(--chip-alert-fg)]',
                  )}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={cn(
                        'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                        rule || isBrazil
                          ? 'bg-[#2F7D4A]/15 text-[#2F7D4A]'
                          : 'bg-[var(--chip-alert-bg)] text-[var(--chip-alert-fg)]',
                      )}
                      aria-hidden="true"
                    >
                      {rule || isBrazil ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" />
                      )}
                    </span>

                    <div className="space-y-1.5 min-w-0">
                      <SectionLabel>{country.nome}</SectionLabel>

                      {isBrazil ? (
                        <p className="text-xs text-[var(--text-secondary)]">
                          Viagem nacional (documento brasileiro com foto).
                        </p>
                      ) : rule ? (
                        <>
                          <div className="space-y-0.5 text-xs font-medium text-[var(--text-primary)]">
                            <p className="flex items-center gap-1.5">
                              {rule.semVisto ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[#2F7D4A]" aria-hidden="true" />
                                  Não precisa de visto (entra como turista com passaporte)
                                </>
                              ) : (
                                <>
                                  <AlertCircle
                                    className="h-3.5 w-3.5 text-[var(--chip-alert-fg)]"
                                    aria-hidden="true"
                                  />
                                  Exige visto ou autorização eletrônica prévia
                                </>
                              )}
                            </p>
                            {rule.soComRG && (
                              <p className="flex items-center gap-1.5">
                                <Check className="h-3.5 w-3.5 text-[#2F7D4A]" aria-hidden="true" />
                                Entra só com RG / documento de identidade
                              </p>
                            )}
                          </div>

                          {rule.requisitos.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {rule.requisitos.map((req) => (
                                <Badge key={req} variant="neutral">
                                  {req}
                                </Badge>
                              ))}
                            </div>
                          )}

                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {rule.permanenciaDias
                              ? `permanência de até ${rule.permanenciaDias} dias`
                              : 'permanência não informada'}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            Fonte: {rule.fonte || 'não informada'}
                            {rule.conferidoEm
                              ? ` · conferido em ${formatShortDate(rule.conferidoEm)}`
                              : ''}
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-[var(--text-secondary)]">
                          Regra de entrada para brasileiros ainda não registrada para {country.nome}.
                        </p>
                      )}
                    </div>
                  </div>

                  {!isBrazil && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setVisaCountry(country)}
                      className="shrink-0"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      {rule ? 'Editar' : 'Definir'}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[11px] text-[var(--text-muted)]">
          Para passaporte brasileiro. O app não preenche nem presume essas regras: confira no Portal
          Consular do Itamaraty e no site oficial do país (consulado ou imigração) — elas mudam.
        </p>
      </Card>

      {/* Documentos */}
      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Documentos
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Situação de vistos, seguro, vacinas, passagens e ingressos — com validade conferida
              contra as datas da viagem. Arquivos e números completos ficam fora do app.
            </p>
          </div>
          <Button onClick={() => setDocModalState({ open: true, doc: null })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo documento
          </Button>
        </div>

        {/* Desta viagem */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">Desta viagem</h3>
            <span className="text-xs text-[var(--text-muted)]">{tripDocs.length}</span>
          </div>

          {tripDocs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-card)] px-4 py-3 text-xs text-[var(--text-muted)]">
              Nenhum documento específico desta viagem.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)]">
              {tripDocs.map((doc) => (
                <DocumentListItem
                  key={doc.id}
                  doc={doc}
                  trip={trip}
                  countryName={doc.paisEmissor ? countryByIso2.get(doc.paisEmissor)?.nome : undefined}
                  onMarkObtained={() => void handleMarkObtained(doc)}
                  onEdit={() => setDocModalState({ open: true, doc })}
                  onDelete={() => void handleDeleteDoc(doc)}
                />
              ))}
            </ul>
          )}
        </div>

        {/* Pessoais */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Pessoais (valem para todas as viagens)
            </h3>
            <span className="text-xs text-[var(--text-muted)]">{personalDocs.length}</span>
          </div>

          {personalDocs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-card)] px-4 py-3 text-xs text-[var(--text-muted)]">
              Nenhum documento pessoal cadastrado (ex.: passaporte, vacina de febre amarela).
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)]">
              {personalDocs.map((doc) => (
                <DocumentListItem
                  key={doc.id}
                  doc={doc}
                  trip={trip}
                  countryName={doc.paisEmissor ? countryByIso2.get(doc.paisEmissor)?.nome : undefined}
                  onMarkObtained={() => void handleMarkObtained(doc)}
                  onEdit={() => setDocModalState({ open: true, doc })}
                  onDelete={() => void handleDeleteDoc(doc)}
                />
              ))}
            </ul>
          )}
        </div>
      </Card>

      {visaCountry && (
        <VisaRuleModal
          open={Boolean(visaCountry)}
          country={visaCountry}
          onClose={() => setVisaCountry(null)}
        />
      )}

      <TravelDocModal
        open={docModalState.open}
        doc={docModalState.doc}
        defaultTripId={trip.id}
        trips={trips}
        countries={countries}
        onClose={() => setDocModalState({ open: false, doc: null })}
      />
    </div>
  );
}

function DocumentListItem({
  doc,
  trip,
  countryName,
  onMarkObtained,
  onEdit,
  onDelete,
}: {
  doc: TravelDoc;
  trip: Trip;
  countryName?: string;
  onMarkObtained: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const alerts = evaluateTravelDocAlerts(doc, trip);

  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between hover:bg-[var(--bg-subtle)]/50">
      <div className="flex items-start gap-2.5 min-w-0">
        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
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
            <span>{doc.escopo === 'pessoal' ? 'documento pessoal' : 'desta viagem'}</span>
            {countryName && <span>{countryName}</span>}
            {doc.validade && <span>validade: {formatShortDate(doc.validade)}</span>}
            {doc.prazoObter && doc.situacao !== 'obtido' && (
              <span>prazo: {formatShortDate(doc.prazoObter)}</span>
            )}
            {doc.prazoAprovacao && doc.situacao !== 'obtido' && (
              <span>aprovação: {doc.prazoAprovacao}</span>
            )}
            {doc.custo && <span>{formatMoney(doc.custo.valor, doc.custo.moeda)}</span>}
          </div>

          {doc.ondeGuardado && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Guardado em: {doc.ondeGuardado}
            </p>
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

          {alerts.map((alert) => (
            <p
              key={alert.code}
              className={cn(
                'flex items-center gap-1 text-[11px] font-medium',
                alert.level === 'error'
                  ? 'text-[var(--chip-alert-fg)]'
                  : 'text-[var(--chip-reserved-fg)]',
              )}
            >
              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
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
          <Button variant="secondary" size="sm" onClick={onMarkObtained}>
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Marcar obtido
          </Button>
        )}

        <button
          type="button"
          onClick={onEdit}
          aria-label={`Editar ${doc.descricao}`}
          title="Editar documento"
          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onDelete}
          aria-label={`Excluir ${doc.descricao}`}
          title="Excluir documento"
          className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}
