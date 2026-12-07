import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  EXPENSE_STATUS_LABELS,
  EXPENSE_STATUS_VALUES,
  getExpenseCategories,
  getPaymentMethods,
  markExpenseAsPaid,
  saveExpense,
  type ExpenseStatus,
} from '@/db/financeActions';
import { fetchAndCacheExchangeRates } from '@/services/exchangeRates';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { City, Expense, Settings, Trip } from '@/types/models';
import { SUPPORTED_CURRENCIES, convertMoneyToBRL } from '@/utils/currency';
import { formatMoney, formatShortDate } from '@/utils/format';

interface ExpenseModalProps {
  open: boolean;
  expense?: Expense | null;
  confirmPayMode?: boolean;
  defaultTripId?: string;
  trips: Trip[];
  cities: City[];
  tripCityIds?: string[];
  settings?: Settings;
  onClose: () => void;
  onSaved?: (expense: Expense) => void;
}

export function ExpenseModal({
  open,
  expense,
  confirmPayMode = false,
  defaultTripId,
  trips,
  cities,
  tripCityIds,
  settings,
  onClose,
  onSaved,
}: ExpenseModalProps) {
  const isEditing = Boolean(expense);

  const [descricao, setDescricao] = useState('');
  const [data, setData] = useState('');
  const [status, setStatus] = useState<ExpenseStatus>('pago');
  const [categoria, setCategoria] = useState('Alimentação');
  const [formaPagamento, setFormaPagamento] = useState('');
  const [tripId, setTripId] = useState('');
  const [cityId, setCityId] = useState('');
  const [valorStr, setValorStr] = useState('');
  const [moeda, setMoeda] = useState('BRL');
  const [useManualRate, setUseManualRate] = useState(false);
  const [manualRateStr, setManualRateStr] = useState('');
  const [fetchingRates, setFetchingRates] = useState(false);
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => getExpenseCategories(settings), [settings]);
  const paymentMethods = useMemo(() => getPaymentMethods(settings), [settings]);

  const selectableCities = useMemo(() => {
    const filtered =
      tripId && tripCityIds && tripId === defaultTripId && tripCityIds.length > 0
        ? cities.filter((c) => tripCityIds.includes(c.id))
        : cities;
    return [...filtered].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [cities, tripId, tripCityIds, defaultTripId]);

  useEffect(() => {
    if (!open) return;

    if (expense) {
      setDescricao(expense.descricao);
      setData(expense.data);
      setStatus(confirmPayMode ? 'pago' : expense.status);
      setCategoria(expense.categoria);
      setFormaPagamento(expense.formaPagamento ?? '');
      setTripId(expense.tripId ?? '');
      setCityId(expense.cityId ?? '');
      setValorStr(String(expense.valorOriginal.valor));
      setMoeda(expense.valorOriginal.moeda);
      const hasManual = expense.taxa?.fonte === 'Cotação manual';
      setUseManualRate(hasManual);
      setManualRateStr(expense.taxa ? String(expense.taxa.valor) : '');
      return;
    }

    setDescricao('');
    setData(new Date().toISOString().slice(0, 10));
    setStatus('pago');
    setCategoria(categories[0] ?? 'Outros');
    setFormaPagamento('');
    setTripId(defaultTripId ?? '');
    setCityId('');
    setValorStr('');
    const tripCurrency = defaultTripId
      ? trips.find((t) => t.id === defaultTripId)?.moedaLocal
      : undefined;
    setMoeda(tripCurrency || 'BRL');
    setUseManualRate(false);
    setManualRateStr('');
  }, [open, expense, confirmPayMode, defaultTripId, categories, trips]);

  if (!open) return null;

  const parsedValor = Number(valorStr.trim().replace(',', '.'));
  const parsedManualRate = Number(manualRateStr.trim().replace(',', '.'));
  const validValor = Number.isFinite(parsedValor) && parsedValor >= 0 ? parsedValor : 0;
  const activeManualRate =
    useManualRate && Number.isFinite(parsedManualRate) && parsedManualRate > 0
      ? parsedManualRate
      : undefined;

  const previewConversion = convertMoneyToBRL(
    { valor: validValor, moeda },
    settings?.rateCache,
    activeManualRate,
  );

  const cachedCurrencyEntry = moeda !== 'BRL' ? settings?.rateCache?.[moeda] : undefined;

  const handleFetchRates = async () => {
    setFetchingRates(true);
    const res = await fetchAndCacheExchangeRates({ force: true });
    setFetchingRates(false);
    if (res.updated) {
      const rateForMoeda = res.rateCache[moeda]?.taxaBRL;
      toast.success(
        rateForMoeda
          ? `Cotação atualizada (${moeda}: ${rateForMoeda.toLocaleString('pt-BR', { minimumFractionDigits: 4 })} R$).`
          : 'Cotações do dia atualizadas.',
      );
    } else {
      toast.info(res.error || 'Sem conexão; mantendo última cotação em cache.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!descricao.trim()) {
      toast.error('Informe a descrição da despesa.');
      return;
    }
    if (!Number.isFinite(parsedValor) || parsedValor < 0) {
      toast.error('Informe um valor válido.');
      return;
    }
    if (moeda !== 'BRL' && useManualRate && (!Number.isFinite(parsedManualRate) || parsedManualRate <= 0)) {
      toast.error('Informe uma taxa de câmbio manual maior que zero.');
      return;
    }

    setSaving(true);
    try {
      let saved: Expense | null;
      if (confirmPayMode && expense) {
        saved = await markExpenseAsPaid(expense.id, {
          realValorOriginal: parsedValor,
          realMoeda: moeda,
          manualRate: activeManualRate,
          formaPagamento: formaPagamento || undefined,
          dataPagamento: data,
        });
      } else {
        saved = await saveExpense({
          id: expense?.id,
          tripId: tripId || undefined,
          cityId: cityId || undefined,
          descricao,
          categoria,
          formaPagamento: formaPagamento || undefined,
          data,
          valorOriginal: { valor: parsedValor, moeda },
          manualRate: activeManualRate,
          status,
        });
      }

      if (saved) {
        toast.success(
          confirmPayMode
            ? `Pagamento de "${saved.descricao}" registrado.`
            : `Despesa "${saved.descricao}" salva.`,
        );
        onSaved?.(saved);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar despesa.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-expense-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-xl overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="modal-expense-title" className="font-serif text-xl font-semibold">
            {confirmPayMode
              ? 'Confirmar pagamento (valor real)'
              : isEditing
                ? 'Editar despesa'
                : 'Nova despesa'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label className="block">
            <SectionLabel className="mb-1">Descrição *</SectionLabel>
            <input
              type="text"
              required
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Jantar no centro histórico, ingresso..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <SectionLabel className="mb-1">Data *</SectionLabel>
              <input
                type="date"
                required
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Situação</SectionLabel>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {EXPENSE_STATUS_VALUES.map((st) => (
                  <option key={st} value={st}>
                    {EXPENSE_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Categoria</SectionLabel>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {!categories.includes(categoria) && <option value={categoria}>{categoria}</option>}
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Valor {confirmPayMode ? 'real *' : '*'}</SectionLabel>
              <input
                type="text"
                required
                value={valorStr}
                onChange={(e) => setValorStr(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Moeda</SectionLabel>
              <select
                value={moeda}
                onChange={(e) => setMoeda(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {moeda !== 'BRL' && (
            <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    Equivalente estimado: {formatMoney(previewConversion.valorBRL, 'BRL')}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {activeManualRate
                      ? `Usando cotação manual: ${activeManualRate.toLocaleString('pt-BR', { minimumFractionDigits: 4 })} R$/${moeda}`
                      : cachedCurrencyEntry
                        ? `Cotação em cache (${formatShortDate(cachedCurrencyEntry.data)}): ${cachedCurrencyEntry.taxaBRL.toLocaleString('pt-BR', { minimumFractionDigits: 4 })} R$/${moeda}`
                        : `Sem cotação em cache para ${moeda} — clique em "Buscar cotação" ou informe manualmente.`}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleFetchRates()}
                  disabled={fetchingRates}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {fetchingRates ? 'Buscando…' : 'Buscar cotação do dia'}
                </Button>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={useManualRate}
                  onChange={(e) => setUseManualRate(e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                Sobrescrever cotação manualmente
              </label>

              {useManualRate && (
                <label className="block">
                  <SectionLabel className="mb-1">Taxa manual (R$ por 1 {moeda})</SectionLabel>
                  <input
                    type="text"
                    value={manualRateStr}
                    onChange={(e) => setManualRateStr(e.target.value)}
                    placeholder="Ex.: 5,65"
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-sm"
                  />
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <SectionLabel className="mb-1">Viagem</SectionLabel>
              <select
                value={tripId}
                onChange={(e) => {
                  setTripId(e.target.value);
                  if (!e.target.value) setCityId('');
                }}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Fora de viagem</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Cidade</SectionLabel>
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Sem cidade específica</option>
                {selectableCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Forma de pagamento</SectionLabel>
              <select
                value={formaPagamento}
                onChange={(e) => setFormaPagamento(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Não informada</option>
                {formaPagamento && !paymentMethods.includes(formaPagamento) && (
                  <option value={formaPagamento}>{formaPagamento}</option>
                )}
                {paymentMethods.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {confirmPayMode ? 'Confirmar pagamento' : 'Salvar despesa'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
