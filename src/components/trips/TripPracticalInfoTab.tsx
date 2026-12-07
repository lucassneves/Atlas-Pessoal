import { useMemo, useState } from 'react';
import { Info, Pencil, Plus, Trash2, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  PRACTICAL_INFO_CATEGORIES,
  PRACTICAL_INFO_CATEGORY_LABELS,
  deletePracticalInfo,
  restorePracticalInfo,
  savePracticalInfo,
  type PracticalInfoCategory,
} from '@/db/practicalInfoActions';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { City, Country, PracticalInfo, Trip, TripDestination } from '@/types/models';
import { formatShortDate } from '@/utils/format';

interface TripPracticalInfoTabProps {
  trip: Trip;
  infos: PracticalInfo[];
  destinations: TripDestination[];
  cities: City[];
  countries: Country[];
}

export function TripPracticalInfoTab({
  trip,
  infos,
  destinations,
  cities,
  countries,
}: TripPracticalInfoTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PracticalInfo | null>(null);

  const [categoria, setCategoria] = useState<PracticalInfoCategory>('emergencia');
  const [titulo, setTitulo] = useState('');
  const [conteudo, setConteudo] = useState('');
  const [countryIso2, setCountryIso2] = useState('');
  const [fonte, setFonte] = useState('');
  const [dataConsulta, setDataConsulta] = useState('');

  const countryByIso2 = useMemo(() => new Map(countries.map((c) => [c.iso2, c])), [countries]);

  const tripCountryIso2s = useMemo(() => {
    const cityById = new Map(cities.map((c) => [c.id, c]));
    const set = new Set<string>();
    for (const d of destinations) {
      const c = cityById.get(d.cityId);
      if (c) set.add(c.countryIso2);
    }
    return Array.from(set);
  }, [destinations, cities]);

  const filteredInfos = useMemo(
    () =>
      infos
        .filter((i) => !categoryFilter || i.categoria === categoryFilter)
        .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')),
    [infos, categoryFilter],
  );

  const openModal = (item?: PracticalInfo | null) => {
    setEditing(item ?? null);
    setCategoria((item?.categoria as PracticalInfoCategory) || 'emergencia');
    setTitulo(item?.titulo ?? '');
    setConteudo(item?.conteudo ?? '');
    setCountryIso2(item?.countryIso2 ?? tripCountryIso2s[0] ?? '');
    setFonte(item?.fonte ?? '');
    setDataConsulta(item?.dataConsulta ?? '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || !conteudo.trim()) {
      toast.error('Informe título e conteúdo.');
      return;
    }

    await savePracticalInfo({
      id: editing?.id,
      tripId: trip.id,
      categoria,
      titulo,
      conteudo,
      countryIso2: countryIso2 || undefined,
      fonte: fonte || undefined,
      dataConsulta: dataConsulta || undefined,
    });

    toast.success(editing ? 'Registro atualizado.' : 'Informação prática adicionada.');
    setModalOpen(false);
    setEditing(null);
  };

  const handleDelete = async (info: PracticalInfo) => {
    const snapshot = await deletePracticalInfo(info.id);
    if (!snapshot) return;
    toast(`Registro "${info.titulo}" excluído.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restorePracticalInfo(snapshot);
        },
      },
    });
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
            Informações práticas
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Emergência, segurança, conectividade, tomadas e orientações desta viagem — tudo
            disponível sem internet. Dados oficiais ficam separados das suas notas, com fonte e
            data da consulta.
          </p>
        </div>

        <Button onClick={() => openModal(null)} className="shrink-0">
          {infos.length === 0 ? (
            <>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Preencher
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo registro
            </>
          )}
        </Button>
      </div>

      {infos.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-card)] px-6 py-12 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-card)] text-[var(--text-muted)]">
            <Info className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Nada registrado ainda</h3>
          <p className="max-w-sm text-xs text-[var(--text-muted)]">
            Comece pelo número de emergência, o contato do seguro e o tipo de tomada.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar informações práticas por categoria"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
            >
              <option value="">Todas as categorias</option>
              {PRACTICAL_INFO_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {PRACTICAL_INFO_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredInfos.map((info) => {
              const catLabel =
                PRACTICAL_INFO_CATEGORY_LABELS[info.categoria as PracticalInfoCategory] ??
                info.categoria;
              const countryName = info.countryIso2
                ? countryByIso2.get(info.countryIso2)?.nome
                : undefined;

              return (
                <div
                  key={info.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/45 p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="neutral">{catLabel}</Badge>
                        {countryName && <Badge variant="planning">{countryName}</Badge>}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openModal(info)}
                          aria-label={`Editar ${info.titulo}`}
                          className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(info)}
                          aria-label={`Excluir ${info.titulo}`}
                          className="rounded-lg p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="font-serif text-base font-semibold text-[var(--text-primary)]">
                      {info.titulo}
                    </h3>
                    <p className="whitespace-pre-line text-xs text-[var(--text-secondary)] leading-relaxed">
                      {info.conteudo}
                    </p>
                  </div>

                  {(info.fonte || info.dataConsulta) && (
                    <p className="border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
                      {info.fonte ? `Fonte: ${info.fonte}` : ''}
                      {info.fonte && info.dataConsulta ? ' · ' : ''}
                      {info.dataConsulta
                        ? `conferido em ${formatShortDate(info.dataConsulta)}`
                        : ''}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-practical-title"
        >
          <div className="atlas-card max-h-[90vh] w-full max-w-lg overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="modal-practical-title" className="font-serif text-xl font-semibold">
                {editing ? 'Editar informação prática' : 'Nova informação prática'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <SectionLabel className="mb-1">Categoria</SectionLabel>
                  <select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value as PracticalInfoCategory)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  >
                    {PRACTICAL_INFO_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {PRACTICAL_INFO_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <SectionLabel className="mb-1">País (opcional)</SectionLabel>
                  <select
                    value={countryIso2}
                    onChange={(e) => setCountryIso2(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  >
                    <option value="">Geral da viagem</option>
                    {countries.map((c) => (
                      <option key={c.iso2} value={c.iso2}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <SectionLabel className="mb-1">Título *</SectionLabel>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex.: Emergência ECU-911 / Tomada tipo A e B (120 V)"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <SectionLabel className="mb-1">Conteúdo *</SectionLabel>
                <textarea
                  rows={4}
                  required
                  value={conteudo}
                  onChange={(e) => setConteudo(e.target.value)}
                  placeholder="Telefones úteis offline, apólice de referência, voltagem, regras locais..."
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <SectionLabel className="mb-1">Fonte oficial (opcional)</SectionLabel>
                  <input
                    type="text"
                    value={fonte}
                    onChange={(e) => setFonte(e.target.value)}
                    placeholder="Ex.: Ministério do Turismo / Seguro"
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  />
                </label>

                <label className="block">
                  <SectionLabel className="mb-1">Data da consulta</SectionLabel>
                  <input
                    type="date"
                    value={dataConsulta}
                    onChange={(e) => setDataConsulta(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => setModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Salvar registro</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Card>
  );
}
