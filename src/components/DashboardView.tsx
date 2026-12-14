import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Calendar, Package, Plus, Wallet } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getCategoryVisual } from '../lib/categoryIcons';
import {
  computeBudgetAlert,
  computeFinancialSummary,
  computeNetFinancialPosition,
  computeOutstandingLiabilitiesSummary,
  computeTotalAvailableFundsCentavos,
  formatCentavos,
  formatDateDisplay,
  formatDateShort,
  getDateRangeForPreset,
  getDeliveryUrgency,
  getFutureExpenseBadgeLabel,
  getMonthRange,
  isDeliveryActive,
  isFutureExpenseInPeriod,
} from '../lib/financeMath';
import type { DateRangePreset, TransactionType } from '../types/finance';
import { CategoryBadge } from './CategoryBadge';
import { InstitutionLogo } from './InstitutionLogo';
import type { NavSection } from './Layout';

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
  onOpenQuickAdd: (initialType?: TransactionType) => void;
  onEditFutureExpense: (id: string) => void;
}

const PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'prev_month', label: 'Previous Month' },
  { id: 'custom', label: 'Custom Range' },
];

export function DashboardView({
  onNavigate,
  onOpenQuickAdd,
  onEditFutureExpense,
}: DashboardViewProps) {
  const {
    todayIso,
    transactions,
    futureExpenses,
    deliveries,
    categories,
    accounts,
    activeAccounts,
    liabilities,
    platforms,
    preferences,
  } = useFinance();
  const [preset, setPreset] = useState<DateRangePreset>('month');
  const [customStart, setCustomStart] = useState(() => getMonthRange(todayIso).start);
  const [customEnd, setCustomEnd] = useState(todayIso);

  const range = useMemo(
    () => getDateRangeForPreset(preset, todayIso, { start: customStart, end: customEnd }),
    [preset, todayIso, customStart, customEnd]
  );

  const summary = useMemo(
    () => computeFinancialSummary(transactions, range, todayIso, futureExpenses),
    [transactions, range, todayIso, futureExpenses]
  );

  const budgetAlert = useMemo(
    () => computeBudgetAlert(preferences.monthlyBudgetCentavos, summary.monthlyExpenseCentavos),
    [preferences.monthlyBudgetCentavos, summary.monthlyExpenseCentavos]
  );

  const totalFunds = useMemo(() => computeTotalAvailableFundsCentavos(accounts), [accounts]);
  const liabSummary = useMemo(() => computeOutstandingLiabilitiesSummary(liabilities), [liabilities]);
  const netPosition = useMemo(
    () => computeNetFinancialPosition(accounts, liabilities),
    [accounts, liabilities]
  );

  const upcomingList = useMemo(
    () =>
      futureExpenses
        .filter((f) => isFutureExpenseInPeriod(f, range, todayIso))
        .sort((a, b) => a.expectedPaymentDate.localeCompare(b.expectedPaymentDate))
        .slice(0, 5),
    [futureExpenses, range, todayIso]
  );

  const totalUnpaidAmount = useMemo(
    () =>
      futureExpenses
        .filter((f) => f.status === 'Pending')
        .reduce((acc, f) => acc + f.expectedAmountCentavos, 0),
    [futureExpenses]
  );
  const totalUnpaidCount = useMemo(
    () => futureExpenses.filter((f) => f.status === 'Pending').length,
    [futureExpenses]
  );

  const recentTx = useMemo(
    () =>
      transactions
        .filter((t) => t.date >= range.start && t.date <= range.end)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 5),
    [transactions, range]
  );

  const activeDeliveries = useMemo(
    () =>
      deliveries
        .filter((d) => isDeliveryActive(d.status))
        .sort((a, b) => a.expectedDeliveryDate.localeCompare(b.expectedDeliveryDate))
        .slice(0, 5),
    [deliveries]
  );

  const maxBarValue = useMemo(() => {
    let m = 0;
    for (const d of summary.dailySeries) {
      if (d.incomeCentavos > m) m = d.incomeCentavos;
      if (d.expenseCentavos > m) m = d.expenseCentavos;
    }
    return m;
  }, [summary.dailySeries]);

  const getPlatformInstitutionKey = (platName: string) => {
    const found = platforms.find((p) => p.name.toLowerCase() === platName.toLowerCase());
    if (found?.institutionKey) return found.institutionKey;
    const lower = platName.toLowerCase();
    if (lower.includes('shopee')) return 'shopee' as const;
    if (lower.includes('tiktok')) return 'tiktok' as const;
    return 'custom' as const;
  };

  return (
    <div className="space-y-6">
      <section
        aria-label="Date range filter"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                preset === p.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="Custom range start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num text-xs"
              />
              <span>to</span>
              <input
                type="date"
                aria-label="Custom range end date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num text-xs"
              />
            </div>
          )}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-mono-num">
              {formatDateDisplay(range.start)} – {formatDateDisplay(range.end)}
            </span>
          </div>
        </div>
      </section>

      {budgetAlert && budgetAlert.level !== 'healthy' && (
        <div
          role="status"
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 ${
            budgetAlert.level === 'exceeded'
              ? 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/40 dark:border-red-900 dark:text-red-200'
              : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">
                {budgetAlert.level === 'exceeded'
                  ? 'Monthly budget exceeded'
                  : 'Approaching monthly budget limit'}
              </p>
              <p className="text-xs opacity-90 mt-0.5 font-mono-num">
                Actual spend {formatCentavos(budgetAlert.spentCentavos)} of{' '}
                {formatCentavos(budgetAlert.budgetCentavos)} ({budgetAlert.percentConsumed}%)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-semibold underline underline-offset-2 self-start sm:self-center whitespace-nowrap"
          >
            Review Budget
          </button>
        </div>
      )}

      <section aria-label="Financial Overview" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Income</p>
          <p
            data-testid="kpi-total-income"
            className="mt-2 font-mono-num text-2xl font-bold text-emerald-700 dark:text-emerald-400"
          >
            {formatCentavos(summary.totalIncomeCentavos)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {summary.incomeCount} {summary.incomeCount === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Actual Expenses</p>
          <p
            data-testid="kpi-total-expenses"
            className="mt-2 font-mono-num text-2xl font-bold text-rose-700 dark:text-rose-400"
          >
            {formatCentavos(summary.totalExpenseCentavos)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {summary.expenseCount} paid {summary.expenseCount === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Actual Remaining Balance</p>
          <p
            data-testid="kpi-remaining-balance"
            className={`mt-2 font-mono-num text-2xl font-bold ${
              summary.remainingBalanceCentavos < 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatCentavos(summary.remainingBalanceCentavos)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Income minus actual expenses</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Unpaid Future Expenses</p>
            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">Planned</span>
          </div>
          <p
            data-testid="kpi-unpaid-future"
            className="mt-2 font-mono-num text-2xl font-bold text-amber-600 dark:text-amber-400"
          >
            {formatCentavos(summary.unpaidFutureExpenseCentavos)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {summary.unpaidFutureExpenseCount}{' '}
            {summary.unpaidFutureExpenseCount === 1 ? 'commitment' : 'commitments'} in period
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Projected Remaining Balance</p>
            <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">Projected</span>
          </div>
          <p
            data-testid="kpi-projected-balance"
            className={`mt-2 font-mono-num text-2xl font-bold ${
              summary.projectedRemainingBalanceCentavos < 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-teal-700 dark:text-teal-400'
            }`}
          >
            {formatCentavos(summary.projectedRemainingBalanceCentavos)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">After unpaid future expenses</p>
        </div>
      </section>

      {/* Accounts, Available Funds & Liabilities Strip */}
      <section
        aria-label="Accounts and financing balances"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#00A651]" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Accounts &amp; Financial Position
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('accounts')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline self-start sm:self-center whitespace-nowrap"
          >
            <span>Manage accounts, transfers &amp; loans</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 p-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Available Funds</p>
            <p data-testid="dash-available-funds" className="mt-1 font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
              {formatCentavos(totalFunds)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 p-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Outstanding PayLater</p>
            <p data-testid="dash-paylater" className="mt-1 font-mono-num text-base font-bold text-amber-600 dark:text-amber-400">
              {formatCentavos(liabSummary.payLaterCentavos)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 p-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Outstanding Loans</p>
            <p data-testid="dash-loans" className="mt-1 font-mono-num text-base font-bold text-rose-700 dark:text-rose-400">
              {formatCentavos(liabSummary.loanCentavos)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 p-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Net Position</p>
            <p
              data-testid="dash-net-position"
              className={`mt-1 font-mono-num text-base font-bold ${
                netPosition < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-teal-700 dark:text-teal-400'
              }`}
            >
              {formatCentavos(netPosition)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {activeAccounts.slice(0, 6).map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => onNavigate('accounts')}
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors flex flex-col gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <InstitutionLogo
                  institutionKey={acc.institutionKey}
                  name={acc.name}
                  iconKey={acc.iconKey}
                  color={acc.color}
                  customImageDataUrl={acc.customImageDataUrl}
                  size="sm"
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                  {acc.name}
                </span>
              </div>
              <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white truncate">
                {formatCentavos(acc.balanceCentavos)}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section
        aria-label="Spending cadence and savings overview"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Daily Actual Expenses</p>
            <p
              data-testid="cadence-daily"
              className="mt-1.5 font-mono-num text-xl font-semibold text-slate-900 dark:text-white"
            >
              {formatCentavos(summary.dailyExpenseCentavos)}
            </p>
          </div>
          <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500">
            {formatDateDisplay(todayIso)}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Weekly Actual Expenses</p>
            <p
              data-testid="cadence-weekly"
              className="mt-1.5 font-mono-num text-xl font-semibold text-slate-900 dark:text-white"
            >
              {formatCentavos(summary.weeklyExpenseCentavos)}
            </p>
          </div>
          <span className="text-xs text-slate-400 dark:text-slate-500">Current week</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly Actual Expenses</p>
            <p
              data-testid="cadence-monthly"
              className="mt-1.5 font-mono-num text-xl font-semibold text-slate-900 dark:text-white"
            >
              {formatCentavos(summary.monthlyExpenseCentavos)}
            </p>
          </div>
          <span className="text-xs text-slate-400 dark:text-slate-500">Current month</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Savings · Transactions</p>
            <p
              data-testid="kpi-total-savings"
              className="mt-1.5 font-mono-num text-xl font-semibold text-teal-700 dark:text-teal-400"
            >
              {formatCentavos(summary.netSavingsCentavos)}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            <p data-testid="kpi-transaction-count">{summary.transactionCount} tx</p>
            <p>{summary.savingsRatePercent === null ? '—' : `${summary.savingsRatePercent}%`}</p>
          </div>
        </div>
      </section>

      <section
        aria-label="Upcoming Expenses"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Upcoming Expenses
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              Total Unpaid:{' '}
              <strong className="text-amber-600 dark:text-amber-400">
                {formatCentavos(totalUnpaidAmount)}
              </strong>{' '}
              ({totalUnpaidCount})
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('future-expenses')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline self-start sm:self-center whitespace-nowrap"
          >
            <span>Manage future expenses</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {upcomingList.length === 0 ? (
          <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No upcoming unpaid commitments
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Record upcoming bills, subscriptions, or pending orders to track projected balance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('future-expenses')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Future Expense</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {upcomingList.map((fe) => {
              const badge = getFutureExpenseBadgeLabel(fe, todayIso);
              return (
                <div key={fe.id} className="py-3 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onEditFutureExpense(fe.id)}
                    className="text-left min-w-0 flex-1 hover:underline flex items-center gap-3"
                  >
                    <CategoryBadge category={fe.category} categories={categories} showLabel={false} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {fe.description}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDateDisplay(fe.expectedPaymentDate)} · {fe.category} · {badge}
                      </p>
                    </div>
                  </button>
                  <span className="font-mono-num text-sm font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                    {formatCentavos(fe.expectedAmountCentavos)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Income vs Actual Expenses
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cash flow across selected date range
            </p>
          </div>

          {summary.totalIncomeCentavos === 0 && summary.totalExpenseCentavos === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No activity in this date range
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Record income or expenses to compare cash flow across your selected dates.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#00A651]" aria-hidden="true" />
                  Income
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" aria-hidden="true" />
                  Expenses
                </span>
              </div>
              <div className="h-44 flex items-end gap-1.5 overflow-x-auto pt-2 pb-1">
                {summary.dailySeries.slice(-16).map((d) => {
                  const incPct = maxBarValue > 0 ? Math.round((d.incomeCentavos / maxBarValue) * 100) : 0;
                  const expPct = maxBarValue > 0 ? Math.round((d.expenseCentavos / maxBarValue) * 100) : 0;
                  return (
                    <div key={d.date} className="flex-1 min-w-7 flex flex-col items-center gap-1">
                      <div className="w-full h-32 flex items-end justify-center gap-0.5">
                        <div
                          title={`Income ${formatDateDisplay(d.date)}: ${formatCentavos(d.incomeCentavos)}`}
                          style={{ height: `${Math.max(incPct, d.incomeCentavos > 0 ? 6 : 0)}%` }}
                          className="w-2.5 bg-[#00A651] rounded-t-xs"
                        />
                        <div
                          title={`Expense ${formatDateDisplay(d.date)}: ${formatCentavos(d.expenseCentavos)}`}
                          style={{ height: `${Math.max(expPct, d.expenseCentavos > 0 ? 6 : 0)}%` }}
                          className="w-2.5 bg-rose-500 rounded-t-xs"
                        />
                      </div>
                      <span className="text-[10px] font-mono-num text-slate-400 truncate">
                        {formatDateShort(d.date)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Actual Expense Distribution by Category
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Where your money is going</p>
          </div>

          {summary.categoryBreakdown.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No expense categories yet</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Your spending breakdown by category will appear once expenses are recorded.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {summary.categoryBreakdown.slice(0, 6).map((cat) => {
                const { color } = getCategoryVisual(cat.category, categories);
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CategoryBadge category={cat.category} categories={categories} />
                        <span className="text-slate-400 shrink-0">· {cat.count}</span>
                      </div>
                      <span className="font-mono-num text-slate-600 dark:text-slate-300 shrink-0">
                        {formatCentavos(cat.amountCentavos)} ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, cat.percentage)}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTx.length === 0 ? (
            <div className="py-10 flex flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No transactions in this period
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                Start by logging your income or recording today&apos;s expenses.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenQuickAdd('income')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Income</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenQuickAdd('expense')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Expense</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTx.map((tx) => (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex items-center gap-3">
                    <CategoryBadge category={tx.category} categories={categories} showLabel={false} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {tx.description}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDateDisplay(tx.date)} · {tx.category} · {tx.paymentMethod || 'Not Specified'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono-num text-sm font-semibold shrink-0 ${
                      tx.txSubtype === 'loan_proceeds'
                        ? 'text-sky-700 dark:text-sky-400'
                        : tx.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {formatCentavos(tx.type === 'income' ? tx.amountCentavos : -tx.amountCentavos, {
                      showSign: true,
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-teal-600" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Orders &amp; Deliveries
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deliveries')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              <span>Manage orders</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeDeliveries.length === 0 ? (
            <div className="py-10 flex flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No incoming orders
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                Track upcoming online parcels across Shopee, TikTok Shop, Lazada, and link orders to your expenses.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('deliveries')}
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Track Online Order</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeDeliveries.map((d) => {
                const urgency = getDeliveryUrgency(d, todayIso);
                const platName = d.platform || 'Shopee';
                return (
                  <div key={d.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0 flex items-center gap-3">
                      <InstitutionLogo
                        institutionKey={getPlatformInstitutionKey(platName)}
                        name={platName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {d.itemName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {platName} · ETA {formatDateDisplay(d.expectedDeliveryDate)} · {d.status} ({urgency}) ·{' '}
                          {d.linkedExpenseId ? 'Recorded' : d.orderPaymentStatus}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-semibold text-slate-900 dark:text-white shrink-0">
                      {formatCentavos(d.amountCentavos)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
