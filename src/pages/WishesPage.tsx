import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeftRight,
  ExternalLink,
  Globe,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { db } from '@/db/database';
import {
  WISH_PRIORITY_BADGE,
  WISH_PRIORITY_LABELS,
  buildWishComparisonRows,
  deleteWish,
  restoreWish,
  type WishPriority,
} from '@/db/wishActions';
import { EmptyState } from '@/components/layout/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { TripFormModal } from '@/components/trips/TripFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { WishModal } from '@/components/wishes/WishModal';
import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import type { Wish } from '@/types/models';
import { cn } from '@/utils/cn';
import { convertMoneyToBRL } from '@/utils/currency';
import { formatMoney } from '@/utils/format';

export function WishesPage() {
  const navigate = useNavigate();

  const wishes = useLiveQuery(() => db.wishes.toArray(), [], []);
  const countries = useLiveQuery(() => db.countries.orderBy('nome').toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);
  const settings = useLiveQuery(() => db.settings.get('singleton'));

  const [priorityFilter, setPriorityFilter] = useState<'todas' | WishPriority>('todas');
  const [continentFilter, setContinentFilter] = useState('');
  const [query, setQuery] = useState('');
  const [showCompare, setShowCompare] = useState(false);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);

  const [wishModal, setWishModal] = useState<{ open: boolean; wish?: Wish | null }>({
    open: false,
  });
  const [tripModalOpen, setTripModalOpen] = useState(false);

  const countryByIso2 = useMemo(() => new Map(countries.map((c) => [c.iso2, c])), [countries]);
  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);

  const continents = useMemo(() => {
    const set = new Set<string>();
    for (const c of countries) {
      if (c.continente) set.add(c.continente);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [countries]);

  const filteredWishes = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR');
    const prioRank: Record<WishPriority, number> = { alta: 0, media: 1, baixa: 2 };

    return wishes
      .filter((w) => {
        if (priorityFilter !== 'todas' && w.prioridade !== priorityFilter) return false;
        const country = w.countryIso2 ? countryByIso2.get(w.countryIso2) : undefined;
        if (continentFilter && country?.continente !== continentFilter) return false;
        if (!q) return true;
        const city = w.cityId ? cityById.get(w.cityId) : undefined;
        return `${w.titulo} ${w.motivo ?? ''} ${w.epoca ?? ''} ${country?.nome ?? ''} ${city?.nome ?? ''}`
          .toLocaleLowerCase('pt-BR')
          .includes(q);
      })
      .sort(
        (a, b) =>
          prioRank[a.prioridade] - prioRank[b.prioridade] ||
          a.titulo.localeCompare(b.titulo, 'pt-BR'),
      );
  }, [wishes, priorityFilter, continentFilter, query, countryByIso2, cityById]);

  const comparisonTargetWishes = useMemo(() => {
    if (selectedCompareIds.length > 0) {
      const selectedSet = new Set(selectedCompareIds);
      const picked = filteredWishes.filter((w) => selectedSet.has(w.id));
      if (picked.length > 0) return picked;
    }
    return filteredWishes;
  }, [filteredWishes, selectedCompareIds]);

  const comparisonRows = useMemo(
    () =>
      buildWishComparisonRows(comparisonTargetWishes, countries, cities, settings?.rateCache),
    [comparisonTargetWishes, countries, cities, settings?.rateCache],
  );

  const toggleCompareSelection = (id: string) => {
    setSelectedCompareIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const runUndoableDelete = useUndoableDelete();

  const handleDelete = async (wish: Wish) => {
    const deleted = await runUndoableDelete({
      remove: () => deleteWish(wish.id),
      restore: restoreWish,
      deletedMessage: `Desejo "${wish.titulo}" removido.`,
    });
    if (deleted) {
      setSelectedCompareIds((prev) => prev.filter((id) => id !== wish.id));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lista de desejos"
        subtitle="Destinos e experiências que você quer conhecer, sincronizados com o Meu atlas e comparáveis por época e custo."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {filteredWishes.length > 0 && (
              <Button
                variant={showCompare ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setShowCompare((v) => !v)}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                {showCompare ? 'Ocultar comparação' : 'Comparar destinos'}
              </Button>
            )}
            <Button onClick={() => setWishModal({ open: true, wish: null })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo desejo
            </Button>
          </div>
        }
      />

      {/* Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'todas' as const, label: 'Todas' },
            { id: 'alta' as const, label: 'Alta' },
            { id: 'media' as const, label: 'Média' },
            { id: 'baixa' as const, label: 'Baixa' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setPriorityFilter(pill.id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer',
                priorityFilter === pill.id
                  ? 'bg-[var(--primary)] text-white'
                  : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
              )}
            >
              {pill.label}
            </button>
          ))}

          <select
            aria-label="Filtrar desejos por continente"
            value={continentFilter}
            onChange={(e) => setContinentFilter(e.target.value)}
            className="rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
          >
            <option value="">Todos os continentes</option>
            {continents.map((cont) => (
              <option key={cont} value={cont}>
                {cont}
              </option>
            ))}
          </select>
        </div>

        <label className="relative w-full sm:w-64">
          <span className="sr-only">Buscar desejos</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar destino, época…"
            className="w-full rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] py-1.5 pr-3 pl-8 text-xs"
          />
        </label>
      </div>

      {/* Painel Comparação entre destinos e épocas */}
      {showCompare && comparisonRows.length > 0 && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                Comparação entre destinos e épocas
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {selectedCompareIds.length > 0
                  ? `Comparando ${comparisonRows.length} selecionados.`
                  : 'Marque os cards abaixo para comparar só os escolhidos ou veja todos os filtrados.'}
              </p>
            </div>
            {selectedCompareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCompareIds([])}
                className="text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
              >
                Limpar seleção
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Destino</th>
                  <th className="py-2 px-3">País · Continente</th>
                  <th className="py-2 px-3">Prioridade</th>
                  <th className="py-2 px-3">Época ideal</th>
                  <th className="py-2 px-3 text-right">Custo est. (BRL)</th>
                  <th className="py-2 px-3">Visto (BR)</th>
                  <th className="py-2 pl-3">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {comparisonRows.map((row) => (
                  <tr key={row.wish.id}>
                    <td className="py-2.5 pr-3 font-semibold text-[var(--text-primary)]">
                      {row.wish.titulo}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                      {row.cityName ? `${row.cityName}, ` : ''}
                      {row.countryName} · {row.continent}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant={WISH_PRIORITY_BADGE[row.wish.prioridade]}>
                        {WISH_PRIORITY_LABELS[row.wish.prioridade]}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                      {row.wish.epoca || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-[var(--text-primary)]">
                      {row.estimatedBRL !== null ? formatMoney(row.estimatedBRL, 'BRL') : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">{row.visaSummary}</td>
                    <td className="py-2.5 pl-3 text-[var(--text-muted)] max-w-xs truncate">
                      {row.wish.motivo || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Lista ou Estado vazio */}
      {filteredWishes.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title="Sua lista está vazia"
          description="Guarde aqui os destinos que você quer conhecer. Eles ficam marcados no atlas com a textura de desejo."
          action={
            <Button onClick={() => setWishModal({ open: true, wish: null })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Adicionar o primeiro
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredWishes.map((wish) => {
            const country = wish.countryIso2 ? countryByIso2.get(wish.countryIso2) : undefined;
            const city = wish.cityId ? cityById.get(wish.cityId) : undefined;
            const estimatedBRL = wish.custoEstimado
              ? convertMoneyToBRL(wish.custoEstimado, settings?.rateCache).valorBRL
              : null;
            const isSelectedForCompare = selectedCompareIds.includes(wish.id);

            return (
              <Card key={wish.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={WISH_PRIORITY_BADGE[wish.prioridade]}>
                        {WISH_PRIORITY_LABELS[wish.prioridade]}
                      </Badge>
                      {country && <Badge variant="idea">{country.continente}</Badge>}
                    </div>

                    <div className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={isSelectedForCompare}
                        onChange={() => toggleCompareSelection(wish.id)}
                        aria-label={`Selecionar ${wish.titulo} para comparar`}
                        title="Selecionar para comparar"
                        className="h-4 w-4 accent-[var(--primary)] cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => setWishModal({ open: true, wish })}
                        aria-label={`Editar ${wish.titulo}`}
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(wish)}
                        aria-label={`Excluir ${wish.titulo}`}
                        className="rounded p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                      {wish.titulo}
                    </h3>
                    {country && (
                      <p className="text-xs text-[var(--text-muted)]">
                        {city ? `${city.nome}, ` : ''}
                        {country.nome}
                      </p>
                    )}
                  </div>

                  {(wish.epoca || wish.custoEstimado) && (
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-subtle)] p-2.5 text-xs">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Época ideal
                        </span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {wish.epoca || 'Qualquer'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Custo estimado
                        </span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {wish.custoEstimado
                            ? estimatedBRL !== null && wish.custoEstimado.moeda !== 'BRL'
                              ? `${formatMoney(wish.custoEstimado.valor, wish.custoEstimado.moeda)} (≈ ${formatMoney(estimatedBRL, 'BRL')})`
                              : formatMoney(wish.custoEstimado.valor, wish.custoEstimado.moeda)
                            : '—'}
                        </span>
                      </div>
                    </div>
                  )}

                  {wish.motivo && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {wish.motivo}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                  <div className="flex items-center gap-3">
                    {country && (
                      <Link
                        to="/atlas"
                        className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                      >
                        <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                        Ver no atlas
                      </Link>
                    )}
                    {wish.link && (
                      <a
                        href={wish.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        Referência
                      </a>
                    )}
                  </div>

                  <Button variant="secondary" size="sm" onClick={() => setTripModalOpen(true)}>
                    Planejar viagem
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <WishModal
        open={wishModal.open}
        wish={wishModal.wish}
        countries={countries}
        cities={cities}
        onClose={() => setWishModal({ open: false, wish: null })}
      />

      <TripFormModal
        open={tripModalOpen}
        onClose={() => setTripModalOpen(false)}
        onSaved={(created) => navigate(`/viagens/${created.id}/resumo`)}
      />
    </div>
  );
}
