import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Info, MapPin, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import {
  EXPENSE_STATUS_BADGE,
  EXPENSE_STATUS_LABELS,
  computeTripFinanceSummary,
  deleteBudgetLine,
  deleteExpense,
  restoreBudgetLine,
  restoreExpense,
  type ExpenseStatus,
} from '@/db/financeActions';
import { fetchAndCacheExchangeRates } from '@/services/exchangeRates';
import { BudgetLineModal } from '@/components/finance/BudgetLineModal';
import { ExpenseModal } from '@/components/finance/ExpenseModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type {
  BudgetLine,
  City,
  Expense,
  Settings,
  Trip,
} from '@/types/models';
import { cn } from '@/utils/cn';
import { convertBRLToCurrency } from '@/utils/currency';
import { formatMoney, formatShortDate } from '@/utils/format';

interface TripFinanceTabProps {
  trip: Trip;
  trips: Trip[];
  expenses: Expense[];
  budgetLines: BudgetLine[];
  cities: City[];
  tripCityIds: string[];
  settings?: Settings;
}

export function TripFinanceTab({
  trip,
  trips,
  expenses,
  budgetLines,
  cities,
  tripCityIds,
  settings,
}: TripFinanceTabProps) {
  const [statusFilter, setStatusFilter] = useState<'todas' | ExpenseStatus>('todas');
  const [updatingRates, setUpdatingRates] = useState(false);

  const [expenseModal, setExpenseModal] = useState<{
    open: boolean;
    expense?: Expense | null;
    confirmPayMode?: boolean;
  }>({ open: false });

  const [budgetModal, setBudgetModal] = useState<{
    open: boolean;
    line?: BudgetLine | null;
  }>({ open: false });

  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c.nome])), [cities]);

  const summary = useMemo(
    () => computeTripFinanceSummary(trip, expenses, budgetLines, cities, settings?.rateCache),
    [trip, expenses, budgetLines, cities, settings?.rateCache],
  );

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => (statusFilter === 'todas' ? true : e.status === statusFilter))
      .sort((a, b) => b.data.localeCompare(a.data) || b.createdAt.localeCompare(a.createdAt));
  }, [expenses, statusFilter]);

  const localCurrency = trip.moedaLocal && trip.moedaLocal !== 'BRL' ? trip.moedaLocal : null;
  const localPaidEquiv =
    localCurrency ? convertBRLToCurrency(summary.paidBRL, localCurrency, settings?.rateCache) : null;
  const localEstEquiv =
    localCurrency
      ? convertBRLToCurrency(summary.estimatedBRL, localCurrency, settings?.rateCache)
      : null;

  const handleRefreshRates = async () => {
    setUpdatingRates(true);
    const res = await fetchAndCacheExchangeRates({ force: true });
    setUpdatingRates(false);
    if (res.updated) {
      toast.success('Cotações atualizadas (Exchange Rate API).');
    } else {
      toast.info(res.error || 'Sem conexão; mantendo últimas cotações em cache.');
    }
  };

  const handleDeleteExpense = async (exp: Expense) => {
    const snapshot = await deleteExpense(exp.id);
    if (!snapshot) return;
    toast(`Despesa "${exp.descricao}" excluída.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreExpense(snapshot);
        },
      },
    });
  };

  const handleDeleteBudgetLine = async (line: BudgetLine) => {
    const snapshot = await deleteBudgetLine(line.id);
    if (!snapshot) return;
    toast(`Linha de orçamento "${line.categoria}" removida.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreBudgetLine(snapshot);
        },
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* 6 KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {summary.hasBudget ? formatMoney(summary.budgetBRL, 'BRL') : '—'}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">orçamento</p>
          {trip.orcamento && (
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {formatMoney(trip.orcamento.valor, trip.orcamento.moeda)} · cotação automática
            </p>
          )}
        </Card>

        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {formatMoney(summary.paidBRL, 'BRL')}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">gasto</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {formatMoney(summary.paidBRL, 'BRL')} pago
            {localPaidEquiv !== null && localCurrency
              ? ` · ≈ ${formatMoney(localPaidEquiv, localCurrency)}`
              : ''}
          </p>
        </Card>

        <Card className="p-4">
          <p
            className={cn(
              'font-serif text-2xl font-semibold',
              summary.hasBudget && summary.balanceBRL < 0
                ? 'text-[var(--chip-alert-fg)]'
                : 'text-[var(--text-primary)]',
            )}
          >
            {summary.hasBudget ? formatMoney(summary.balanceBRL, 'BRL') : '—'}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">saldo</p>
          {summary.hasBudget && (
            <div className="mt-1.5 space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    summary.usedPercent > 100 ? 'bg-[var(--chip-alert-fg)]' : 'bg-[var(--primary)]',
                  )}
                  style={{ width: `${Math.min(100, summary.usedPercent)}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">{summary.usedPercent}% usado</p>
            </div>
          )}
        </Card>

        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {summary.perDayBRL !== null ? formatMoney(summary.perDayBRL, 'BRL') : '—'}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">por dia</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {summary.tripDays ? `${summary.tripDays} dias` : 'datas em aberto'}
          </p>
        </Card>

        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {formatMoney(summary.perPersonBRL, 'BRL')}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">por pessoa</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {summary.participantsCount}{' '}
            {summary.participantsCount === 1 ? 'pessoa' : 'pessoas'}
          </p>
        </Card>

        <Card className="p-4">
          <p className="font-serif text-2xl font-semibold text-[var(--text-primary)]">
            {formatMoney(summary.estimatedBRL, 'BRL')}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">estimativas</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            se confirmadas: {formatMoney(summary.projectedTotalBRL, 'BRL')}
            {localEstEquiv !== null && localCurrency
              ? ` · ≈ ${formatMoney(localEstEquiv, localCurrency)}`
              : ''}
          </p>
        </Card>
      </div>

      {/* Dica moeda local + atualizar câmbio */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-[var(--text-muted)]">
        <p className="flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
          <span>
            {localCurrency ? (
              <>
                Moeda local do destino: <strong>{localCurrency}</strong>.{' '}
              </>
            ) : (
              <>
                Dica: em <strong>Editar</strong> viagem, escolha a{' '}
                <strong>moeda local do destino</strong> para ver os valores também nela.{' '}
              </>
            )}
            Rates by Exchange Rate API.
          </span>
        </p>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void handleRefreshRates()}
          disabled={updatingRates}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {updatingRates ? 'Atualizando…' : 'Atualizar câmbio'}
        </Button>
      </div>

      {/* Grade principal: Despesas (esquerda) + Análises (direita) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Despesas */}
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Despesas
            </h2>
            <Button
              size="sm"
              onClick={() => setExpenseModal({ open: true, expense: null, confirmPayMode: false })}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nova despesa
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'todas' as const, label: 'Todas' },
              { id: 'pago' as const, label: 'Pagas' },
              { id: 'a_pagar' as const, label: 'A pagar' },
              { id: 'previsto' as const, label: 'Previstas' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  'rounded-full px-3.5 py-1 text-xs font-medium transition cursor-pointer',
                  statusFilter === tab.id
                    ? 'bg-[var(--primary)] text-white'
                    : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredExpenses.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-card)] px-4 py-6 text-center text-xs text-[var(--text-muted)]">
              Nenhuma despesa encontrada nesta seleção.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {filteredExpenses.map((exp) => {
                const cityName = exp.cityId ? cityById.get(exp.cityId) : undefined;
                return (
                  <li
                    key={exp.id}
                    className="flex flex-col gap-2.5 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="mt-0.5 w-14 shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                        {formatShortDate(exp.data).replace(/\s+\d{4}$/, '')}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {exp.descricao}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {exp.categoria}
                          {cityName ? ` · ${cityName}` : ''}
                          {exp.formaPagamento ? ` · ${exp.formaPagamento}` : ''}
                        </p>
                        {exp.origemPlaceId && (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            <Link
                              to={`/explorar?placeId=${exp.origemPlaceId}`}
                              className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                            >
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              custo do pin {exp.descricao}
                            </Link>{' '}
                            — acompanha o pin; quando pagar, marque como &quot;Pago&quot; com o valor
                            real
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <div className="text-right">
                        {exp.valorOriginal.moeda !== 'BRL' && (
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {formatMoney(exp.valorOriginal.valor, exp.valorOriginal.moeda)}
                          </p>
                        )}
                        <p
                          className={cn(
                            'text-sm font-semibold text-[var(--text-primary)]',
                            exp.valorOriginal.moeda !== 'BRL' && 'text-xs font-normal text-[var(--text-secondary)]',
                          )}
                        >
                          {formatMoney(exp.valorBRL, 'BRL')}
                        </p>
                        {exp.taxa && exp.valorOriginal.moeda !== 'BRL' && (
                          <p className="text-[10px] text-[var(--text-muted)]">
                            {exp.taxa.valor.toLocaleString('pt-BR', { minimumFractionDigits: 4 })}{' '}
                            R$/{exp.valorOriginal.moeda} ·{' '}
                            {exp.taxa.fonte === 'Cotação manual'
                              ? 'cotação manual'
                              : `cotação automática de ${formatShortDate(exp.taxa.data)}`}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Badge variant={EXPENSE_STATUS_BADGE[exp.status]}>
                          {EXPENSE_STATUS_LABELS[exp.status]}
                        </Badge>
                        {exp.status !== 'pago' && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpenseModal({
                                open: true,
                                expense: exp,
                                confirmPayMode: true,
                              })
                            }
                            aria-label={`Marcar pago ${exp.descricao}`}
                            title="Marcar como pago com valor real"
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-0.5 text-[11px] font-medium text-[var(--primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Marcar pago
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpenseModal({
                              open: true,
                              expense: exp,
                              confirmPayMode: false,
                            })
                          }
                          aria-label={`Editar ${exp.descricao}`}
                          className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteExpense(exp)}
                          aria-label={`Excluir ${exp.descricao}`}
                          className="rounded-lg p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Coluna direita: Análises e Orçamento detalhado */}
        <div className="lg:col-span-5 space-y-4">
          {/* Previsto × realizado */}
          <Card className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Previsto × realizado
            </h2>

            {summary.categoryComparison.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Sem categorias registradas nesta viagem ainda.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        <th className="py-1.5 pr-2">Categoria</th>
                        <th className="py-1.5 px-2 text-right">Orçado</th>
                        <th className="py-1.5 px-2 text-right">Previsto</th>
                        <th className="py-1.5 px-2 text-right">Gasto</th>
                        <th className="py-1.5 pl-2 text-right">Diferença</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {summary.categoryComparison.map((row) => (
                        <tr key={row.categoria}>
                          <td className="py-2 pr-2 font-medium text-[var(--text-primary)]">
                            {row.categoria}
                          </td>
                          <td className="py-2 px-2 text-right text-[var(--text-secondary)]">
                            {row.orcado > 0 ? formatMoney(row.orcado, 'BRL') : '—'}
                          </td>
                          <td className="py-2 px-2 text-right text-[var(--text-secondary)]">
                            {formatMoney(row.previsto, 'BRL')}
                          </td>
                          <td className="py-2 px-2 text-right font-semibold text-[var(--text-primary)]">
                            {formatMoney(row.gasto, 'BRL')}
                          </td>
                          <td
                            className={cn(
                              'py-2 pl-2 text-right font-medium',
                              row.diferenca !== null && row.diferenca < 0
                                ? 'text-[var(--chip-alert-fg)]'
                                : 'text-[var(--text-secondary)]',
                            )}
                          >
                            {row.diferenca !== null ? formatMoney(row.diferenca, 'BRL') : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="h-44 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 160 }}>
                    <BarChart data={summary.categoryComparison}>
                      <XAxis dataKey="categoria" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} width={46} />
                      <Tooltip
                        formatter={(val) => formatMoney(Number(val ?? 0), 'BRL')}
                      />
                      <Bar dataKey="orcado" name="Orçado" fill="#D4C9A8" isAnimationActive={false} />
                      <Bar
                        dataKey="previsto"
                        name="Previsto"
                        fill="#7FA5AC"
                        isAnimationActive={false}
                      />
                      <Bar dataKey="gasto" name="Gasto" fill="#1F6F78" isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </Card>

          {/* Orçamento detalhado */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
                Orçamento detalhado
              </h2>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setBudgetModal({ open: true, line: null })}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Linha
              </Button>
            </div>

            {budgetLines.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Detalhe o orçamento por categoria, cidade ou reserva para imprevistos.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                {budgetLines.map((line) => {
                  const cityName = line.cityId ? cityById.get(line.cityId) : undefined;
                  return (
                    <li key={line.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {line.categoria}
                          {cityName ? ` · ${cityName}` : ''}
                        </p>
                        {line.reserva ? (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            Inclui reserva de {formatMoney(line.reserva, 'BRL')}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {formatMoney(line.orcado + (line.reserva ?? 0), 'BRL')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setBudgetModal({ open: true, line })}
                          aria-label={`Editar orçamento ${line.categoria}`}
                          className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBudgetLine(line)}
                          aria-label={`Excluir orçamento ${line.categoria}`}
                          className="rounded p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Por cidade */}
          <Card className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Por cidade
            </h2>
            {summary.byCity.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Ligue as despesas às cidades para ver este total.
              </p>
            ) : (
              <BreakdownBars rows={summary.byCity} />
            )}
          </Card>

          {/* Por forma de pagamento */}
          <Card className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Por forma de pagamento
            </h2>
            {summary.byPaymentMethod.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Sem dados.</p>
            ) : (
              <BreakdownBars rows={summary.byPaymentMethod} />
            )}
          </Card>
        </div>
      </div>

      <ExpenseModal
        open={expenseModal.open}
        expense={expenseModal.expense}
        confirmPayMode={expenseModal.confirmPayMode}
        defaultTripId={trip.id}
        trips={trips}
        cities={cities}
        tripCityIds={tripCityIds}
        settings={settings}
        onClose={() => setExpenseModal({ open: false, expense: null, confirmPayMode: false })}
      />

      <BudgetLineModal
        open={budgetModal.open}
        tripId={trip.id}
        line={budgetModal.line}
        cities={cities}
        tripCityIds={tripCityIds}
        settings={settings}
        onClose={() => setBudgetModal({ open: false, line: null })}
      />
    </div>
  );
}

function BreakdownBars({
  rows,
}: {
  rows: Array<{ label: string; pago: number; previsto: number; total: number }>;
}) {
  const max = Math.max(...rows.map((r) => r.total), 1);

  return (
    <div className="space-y-2.5 text-xs">
      {rows.map((row) => (
        <div key={row.label} className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[var(--text-primary)] truncate">{row.label}</span>
            <span className="shrink-0 text-[var(--text-secondary)]">
              {formatMoney(row.pago, 'BRL')}
              {row.previsto > 0 ? ` (+ ${formatMoney(row.previsto, 'BRL')} prev.)` : ''}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-[var(--primary)]"
              style={{ width: `${Math.min(100, Math.round((row.total / max) * 100))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
