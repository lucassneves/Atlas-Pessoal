import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, Pencil, Plus, RefreshCw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { db } from '@/db/database';
import {
  EXPENSE_STATUS_BADGE,
  EXPENSE_STATUS_LABELS,
  computeGlobalFinanceSummary,
  deleteExpense,
  restoreExpense,
  type BreakdownRow,
} from '@/db/financeActions';
import { fetchAndCacheExchangeRates } from '@/services/exchangeRates';
import { ExpenseModal } from '@/components/finance/ExpenseModal';
import { FinanceListsModal } from '@/components/finance/FinanceListsModal';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Expense } from '@/types/models';
import { cn } from '@/utils/cn';
import { formatMoney, formatPeriodWithoutDuration, formatShortDate } from '@/utils/format';

export function FinancePage() {
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const expenses = useLiveQuery(() => db.expenses.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);
  const settings = useLiveQuery(() => db.settings.get('singleton'));

  const [yearFilter, setYearFilter] = useState('');
  const [updatingRates, setUpdatingRates] = useState(false);
  const [listsModalOpen, setListsModalOpen] = useState(false);
  const [expenseModal, setExpenseModal] = useState<{
    open: boolean;
    expense?: Expense | null;
    confirmPayMode?: boolean;
  }>({ open: false });

  const summary = useMemo(
    () =>
      computeGlobalFinanceSummary(
        trips,
        expenses,
        cities,
        settings?.rateCache,
        yearFilter,
      ),
    [trips, expenses, cities, settings?.rateCache, yearFilter],
  );

  const handleRefreshRates = async () => {
    setUpdatingRates(true);
    const res = await fetchAndCacheExchangeRates({ force: true });
    setUpdatingRates(false);
    if (res.updated) {
      toast.success('Cotações atualizadas via Exchange Rate API.');
    } else {
      toast.info(res.error || 'Sem conexão; usando últimas cotações em cache.');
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financeiro"
        subtitle="Orçamentos e gastos de todas as viagens, sempre consolidados em reais — sem perder os valores originais."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setListsModalOpen(true)}>
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Categorias e pagamentos
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleRefreshRates()}
              disabled={updatingRates}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {updatingRates ? 'Atualizando…' : 'Atualizar câmbio'}
            </Button>
            <Button
              onClick={() => setExpenseModal({ open: true, expense: null, confirmPayMode: false })}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova despesa
            </Button>
          </div>
        }
      />

      {/* Filtro Período */}
      <div className="flex items-center gap-3">
        <label className="space-y-1">
          <SectionLabel>Período</SectionLabel>
          <select
            aria-label="Filtrar financeiro por período"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs font-medium"
          >
            <option value="">Todos os anos</option>
            {summary.availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* 4 KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="font-serif text-3xl font-semibold text-[var(--text-primary)]">
            {formatMoney(summary.totalPaidBRL, 'BRL')}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">gasto total</p>
          <p className="text-[11px] text-[var(--text-muted)]">
            {summary.totalPaidCount} {summary.totalPaidCount === 1 ? 'despesa' : 'despesas'}
          </p>
        </Card>

        <Card className="p-4">
          <p className="font-serif text-3xl font-semibold text-[var(--text-primary)]">
            {formatMoney(summary.totalEstimatedBRL, 'BRL')}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
            estimativas em aberto
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">não somadas ao gasto</p>
        </Card>

        <Card className="p-4">
          <p className="font-serif text-3xl font-semibold text-[var(--text-primary)]">
            {summary.tripsWithFinanceCount}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
            viagens com finanças
          </p>
        </Card>

        <Card className="p-4">
          <p className="font-serif text-3xl font-semibold text-[var(--text-primary)]">
            {formatMoney(summary.outOfTripPaidBRL, 'BRL')}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">fora de viagens</p>
          <p className="text-[11px] text-[var(--text-muted)]">ex.: passaporte, vacinas, equipamentos</p>
        </Card>
      </div>

      {/* Por viagem — orçamento × custo real */}
      <Card className="space-y-3">
        <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
          Por viagem — orçamento × custo real
        </h2>

        {summary.perTripRows.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Nenhuma viagem possui orçamento ou despesa registrada neste período.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Viagem</th>
                  <th className="py-2 px-3 text-right">Orçamento</th>
                  <th className="py-2 px-3 text-right">Gasto</th>
                  <th className="py-2 px-3 text-right">Diferença</th>
                  <th className="py-2 px-3 text-right">Por dia</th>
                  <th className="py-2 pl-3 text-right">Por pessoa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {summary.perTripRows.map((row) => (
                  <tr key={row.trip.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="py-3 pr-3">
                      <Link
                        to={`/viagens/${row.trip.id}/financeiro`}
                        className="font-semibold text-[var(--primary)] hover:underline"
                      >
                        {row.trip.nome}
                      </Link>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {formatPeriodWithoutDuration(
                          row.trip.inicio,
                          row.trip.fim,
                          row.trip.dataEmAberto,
                        )}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right text-[var(--text-secondary)]">
                      {row.budgetBRL !== null ? formatMoney(row.budgetBRL, 'BRL') : '—'}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {formatMoney(row.paidBRL, 'BRL')}
                      </span>
                      {row.estimatedBRL > 0 && (
                        <span className="block text-[10px] text-[var(--text-muted)]">
                          + {formatMoney(row.estimatedBRL, 'BRL')} previsto
                        </span>
                      )}
                    </td>
                    <td
                      className={cn(
                        'py-3 px-3 text-right font-medium',
                        row.diffBRL !== null && row.diffBRL < 0
                          ? 'text-[var(--chip-alert-fg)]'
                          : 'text-[var(--text-secondary)]',
                      )}
                    >
                      {row.diffBRL !== null ? formatMoney(row.diffBRL, 'BRL') : '—'}
                    </td>
                    <td className="py-3 px-3 text-right text-[var(--text-secondary)]">
                      {row.perDayBRL !== null ? formatMoney(row.perDayBRL, 'BRL') : '—'}
                    </td>
                    <td className="py-3 pl-3 text-right text-[var(--text-secondary)]">
                      {formatMoney(row.perPersonBRL, 'BRL')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Histórico anual · Por categoria · Por forma de pagamento */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="space-y-3">
          <h2 className="font-serif text-base font-semibold text-[var(--text-primary)]">
            Histórico anual
          </h2>
          {summary.byYear.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Sem dados.</p>
          ) : (
            <>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 280, height: 140 }}>
                  <BarChart data={summary.byYear}>
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} width={42} />
                    <Tooltip formatter={(val) => formatMoney(Number(val ?? 0), 'BRL')} />
                    <Bar dataKey="pago" name="Pago" fill="#1F6F78" isAnimationActive={false} />
                    <Bar
                      dataKey="previsto"
                      name="Previsto"
                      fill="#9ABAC0"
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <GlobalBreakdownList rows={summary.byYear} />
            </>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="font-serif text-base font-semibold text-[var(--text-primary)]">
            Por categoria
          </h2>
          {summary.byCategory.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Sem dados.</p>
          ) : (
            <GlobalBreakdownList rows={summary.byCategory} />
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="font-serif text-base font-semibold text-[var(--text-primary)]">
            Por forma de pagamento
          </h2>
          {summary.byPaymentMethod.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Sem dados.</p>
          ) : (
            <GlobalBreakdownList rows={summary.byPaymentMethod} />
          )}
        </Card>
      </div>

      {/* Comparação entre destinos */}
      <Card className="space-y-3">
        <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
          Comparação entre destinos
        </h2>
        {summary.byDestination.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Ligue despesas a viagens ou cidades para comparar destinos.
          </p>
        ) : (
          <GlobalBreakdownList rows={summary.byDestination} />
        )}
      </Card>

      {/* Gastos fora de viagens */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
            Gastos fora de viagens
          </h2>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setExpenseModal({ open: true, expense: null, confirmPayMode: false })}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Lançar gasto
          </Button>
        </div>

        {summary.outOfTripExpenses.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Nenhum. Use para custos como passaporte, vacinas ou equipamentos de viagem.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {summary.outOfTripExpenses.map((exp) => (
              <li
                key={exp.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {exp.descricao}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {formatShortDate(exp.data)} · {exp.categoria}
                    {exp.formaPagamento ? ` · ${exp.formaPagamento}` : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {formatMoney(exp.valorBRL, 'BRL')}
                    </p>
                    {exp.valorOriginal.moeda !== 'BRL' && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {formatMoney(exp.valorOriginal.valor, exp.valorOriginal.moeda)}
                      </p>
                    )}
                  </div>
                  <Badge variant={EXPENSE_STATUS_BADGE[exp.status]}>
                    {EXPENSE_STATUS_LABELS[exp.status]}
                  </Badge>
                  {exp.status !== 'pago' && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpenseModal({ open: true, expense: exp, confirmPayMode: true })
                      }
                      aria-label={`Marcar pago ${exp.descricao}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] px-2 py-0.5 text-[11px] font-medium text-[var(--primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Marcar pago
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setExpenseModal({ open: true, expense: exp, confirmPayMode: false })
                    }
                    aria-label={`Editar ${exp.descricao}`}
                    className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteExpense(exp)}
                    aria-label={`Excluir ${exp.descricao}`}
                    className="rounded p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ExpenseModal
        open={expenseModal.open}
        expense={expenseModal.expense}
        confirmPayMode={expenseModal.confirmPayMode}
        trips={trips}
        cities={cities}
        settings={settings}
        onClose={() => setExpenseModal({ open: false, expense: null, confirmPayMode: false })}
      />

      <FinanceListsModal
        open={listsModalOpen}
        settings={settings}
        onClose={() => setListsModalOpen(false)}
      />
    </div>
  );
}

function GlobalBreakdownList({ rows }: { rows: BreakdownRow[] }) {
  const max = Math.max(...rows.map((r) => r.total), 1);

  return (
    <div className="space-y-2 text-xs">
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
