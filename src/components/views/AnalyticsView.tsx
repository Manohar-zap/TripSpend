import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTripSpend } from '../../context/TripSpendContext';
import { CATEGORIES, CATEGORY_MAP } from '../../lib/categories';
import { formatMoney } from '../../lib/currencies';
import { formatShortDate, round2 } from '../../lib/utils';

export function AnalyticsView() {
  const { activeTrip, tripExpenses, balances, totalSpent, remainingBudget, budgetUtilization } =
    useTripSpend();

  const categoryData = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of tripExpenses) {
      totals.set(e.category, round2((totals.get(e.category) ?? 0) + e.amount));
    }
    return CATEGORIES.map((cat) => ({
      name: cat.shortLabel,
      value: totals.get(cat.id) ?? 0,
      color: cat.chartColor,
    }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [tripExpenses]);

  const dailyData = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const e of tripExpenses) {
      byDate.set(e.expenseDate, round2((byDate.get(e.expenseDate) ?? 0) + e.amount));
    }
    const sorted = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b));
    let running = 0;
    return sorted.map(([date, amount]) => {
      running = round2(running + amount);
      return {
        date: formatShortDate(date),
        amount,
        cumulative: running,
      };
    });
  }, [tripExpenses]);

  const memberData = useMemo(
    () =>
      balances.map((b) => ({
        name: b.member.name,
        paid: b.paid,
        share: b.actualShare,
        color: b.member.color,
      })),
    [balances]
  );

  if (!activeTrip) return null;

  const tooltipStyle = {
    backgroundColor: 'var(--ts-surface)',
    border: '1px solid var(--ts-border-strong)',
    borderRadius: '12px',
    fontSize: '12px',
    color: 'var(--ts-text)',
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">Analytics & Charts</h2>
        <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
          Visual breakdown of spending across categories, days, and group contributions.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Spent', value: formatMoney(totalSpent, activeTrip.currency), accent: 'text-[#44C47D]' },
          { label: 'Total Budget', value: formatMoney(activeTrip.budget, activeTrip.currency), accent: 'text-[var(--ts-text)]' },
          {
            label: 'Remaining',
            value: formatMoney(remainingBudget, activeTrip.currency),
            accent: remainingBudget < 0 ? 'text-rose-400' : 'text-sky-400',
          },
          { label: 'Budget Used', value: `${budgetUtilization}%`, accent: budgetUtilization > 100 ? 'text-rose-400' : 'text-amber-400' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ts-text-muted)]">
              {kpi.label}
            </p>
            <p className={`text-xl font-extrabold tabular-nums mt-1 ${kpi.accent}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Category Pie Chart */}
        <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
          <h3 className="text-sm font-bold mb-3">Spending by Category</h3>
          {categoryData.length === 0 ? (
            <p className="text-xs text-[var(--ts-text-muted)] py-12 text-center">Add expenses to view chart.</p>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="w-full h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: unknown) => formatMoney(Number(val) || 0, activeTrip.currency)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
                {categoryData.map((c) => {
                  const pct = totalSpent > 0 ? Math.round((c.value / totalSpent) * 100) : 0;
                  return (
                    <div key={c.name} className="flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="font-semibold text-[var(--ts-text-secondary)] truncate">
                          {c.name}
                        </span>
                      </div>
                      <span className="font-bold tabular-nums shrink-0 whitespace-nowrap">
                        {formatMoney(c.value, activeTrip.currency)} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Daily Spending Bar Chart */}
        <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
          <h3 className="text-sm font-bold mb-3">Daily Spending</h3>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#8FA0B2', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#8FA0B2', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: unknown) => formatMoney(Number(val) || 0, activeTrip.currency)}
                />
                <Bar dataKey="amount" fill="#44C47D" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Individual Contribution vs Share */}
        <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
          <h3 className="text-sm font-bold mb-3">Paid vs. Actual Share</h3>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={memberData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#8FA0B2', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#8FA0B2', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: unknown) => formatMoney(Number(val) || 0, activeTrip.currency)}
                />
                <Bar dataKey="paid" name="Paid" fill="#44C47D" radius={[6, 6, 0, 0]} />
                <Bar dataKey="share" name="Actual Share" fill="#3B82F6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cumulative Spending Trend */}
        <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
          <h3 className="text-sm font-bold mb-3">Spending Trend (Cumulative)</h3>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="tsAreaEmerald" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#44C47D" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#44C47D" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#8FA0B2', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#8FA0B2', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: unknown) => formatMoney(Number(val) || 0, activeTrip.currency)}
                />
                <Area
                  type="monotone"
                  dataKey="cumulative"
                  name="Total Spent"
                  stroke="#44C47D"
                  strokeWidth={2.5}
                  fill="url(#tsAreaEmerald)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category mini table */}
      {categoryData.length > 0 && (
        <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
          <h3 className="text-sm font-bold mb-3">Category Distribution</h3>
          <div className="flex flex-col gap-2.5">
            {CATEGORIES.filter((cat) =>
              tripExpenses.some((e) => e.category === cat.id)
            ).map((cat) => {
              const sum = tripExpenses
                .filter((e) => e.category === cat.id)
                .reduce((s, e) => s + e.amount, 0);
              const pct = totalSpent > 0 ? Math.round((sum / totalSpent) * 100) : 0;
              return (
                <div key={cat.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{CATEGORY_MAP[cat.id].label}</span>
                    <span className="tabular-nums">
                      {formatMoney(sum, activeTrip.currency)} · {pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--ts-surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: cat.chartColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
