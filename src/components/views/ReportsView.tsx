import { Download, Printer } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { CATEGORIES } from '../../lib/categories';
import { formatMoney } from '../../lib/currencies';
import { getExpensePayers } from '../../lib/finance';
import { csvEscape, downloadTextFile, formatShortDate } from '../../lib/utils';

export function ReportsView() {
  const {
    activeTrip,
    tripMembers,
    tripExpenses,
    balances,
    debtSuggestions,
    totalSpent,
    remainingBudget,
    budgetUtilization,
    pushToast,
  } = useTripSpend();

  if (!activeTrip) return null;

  const memberMap = new Map(tripMembers.map((m) => [m.id, m]));

  const exportExpensesCsv = () => {
    const header = [
      'Date',
      'Title',
      'Description',
      'Category',
      'Amount',
      'Currency',
      'Paid By',
      'Split Method',
      'Participants',
      'Notes',
    ].join(',');

    const rows = tripExpenses.map((e) =>
      [
        csvEscape(e.expenseDate),
        csvEscape(e.title),
        csvEscape(e.description),
        csvEscape(e.category),
        csvEscape(e.amount.toFixed(2)),
        csvEscape(activeTrip.currency),
        csvEscape(
          getExpensePayers(e)
            .map((p) => `${memberMap.get(p.memberId)?.name ?? 'Unknown'}: ${p.amountPaid}`)
            .join(' | ')
        ),
        csvEscape(e.splitMethod),
        csvEscape(
          e.participants
            .map((p) => `${memberMap.get(p.memberId)?.name ?? '?'}: ${p.shareAmount}`)
            .join(' | ')
        ),
        csvEscape(e.notes ?? ''),
      ].join(',')
    );

    const filename = `TripSpend_${activeTrip.name.replace(/[^a-zA-Z0-9]+/g, '_')}_expenses.csv`;
    downloadTextFile(filename, [header, ...rows].join('\n'));
    pushToast(`Exported ${tripExpenses.length} expenses to CSV`);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Reports & Export</h2>
          <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
            Download CSV spreadsheets or print a clean summary report for the whole group.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportExpensesCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#44C47D] hover:bg-[#34B36D] text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print Report
          </button>
        </div>
      </div>

      {/* Printable Trip Report Card */}
      <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-5 sm:p-6 shadow-[var(--ts-shadow-card)] print-card flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--ts-border)] pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#44C47D]">
              TripSpend Official Summary
            </p>
            <h3 className="text-2xl font-extrabold mt-0.5">{activeTrip.name}</h3>
            <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
              {activeTrip.destination} · {formatShortDate(activeTrip.startDate)} –{' '}
              {formatShortDate(activeTrip.endDate)}
            </p>
          </div>
          <div className="text-left sm:text-right tabular-nums">
            <p className="text-[11px] font-bold uppercase text-[var(--ts-text-muted)]">
              Total Spent
            </p>
            <p className="text-3xl font-extrabold text-[#44C47D]">
              {formatMoney(totalSpent, activeTrip.currency)}
            </p>
            <p className="text-xs text-[var(--ts-text-muted)]">
              Budget {formatMoney(activeTrip.budget, activeTrip.currency)} ({budgetUtilization}% used
              · {formatMoney(remainingBudget, activeTrip.currency)} left)
            </p>
          </div>
        </div>

        {/* Member Contribution Table */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)] mb-2.5">
            Member Contribution & Final Balances
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ts-border)] text-[var(--ts-text-muted)]">
                  <th className="py-2 pr-3 font-bold">Member</th>
                  <th className="py-2 px-3 font-bold text-right">Paid</th>
                  <th className="py-2 px-3 font-bold text-right">Actual Share</th>
                  <th className="py-2 px-3 font-bold text-right">Settled Out</th>
                  <th className="py-2 pl-3 font-bold text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ts-border)]">
                {balances.map((b) => (
                  <tr key={b.member.id}>
                    <td className="py-2.5 pr-3 font-bold">{b.member.name}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatMoney(b.paid, activeTrip.currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatMoney(b.actualShare, activeTrip.currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatMoney(b.settlementsPaid, activeTrip.currency)}
                    </td>
                    <td
                      className={`py-2.5 pl-3 text-right font-extrabold tabular-nums ${
                        b.netBalance > 0.01
                          ? 'text-[#44C47D]'
                          : b.netBalance < -0.01
                            ? 'text-rose-400'
                            : 'text-[var(--ts-text-muted)]'
                      }`}
                    >
                      {b.netBalance > 0.01
                        ? `Receives ${formatMoney(b.netBalance, activeTrip.currency)}`
                        : b.netBalance < -0.01
                          ? `Owes ${formatMoney(Math.abs(b.netBalance), activeTrip.currency)}`
                          : 'Settled'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pending Settlements Summary */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)] mb-2">
            Settlement Summary
          </h4>
          {debtSuggestions.length === 0 ? (
            <p className="text-xs text-[#44C47D] font-semibold">All group balances are settled.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {debtSuggestions.map((d, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--ts-surface-2)]"
                >
                  <span>
                    <strong>{d.fromMember.name}</strong> pays <strong>{d.toMember.name}</strong>
                  </span>
                  <span className="font-extrabold tabular-nums">
                    {formatMoney(d.amount, activeTrip.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Category Breakdown */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)] mb-2">
            Category-wise Breakdown
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CATEGORIES.map((cat) => {
              const sum = tripExpenses
                .filter((e) => e.category === cat.id)
                .reduce((s, e) => s + e.amount, 0);
              if (sum <= 0) return null;
              return (
                <div
                  key={cat.id}
                  className="p-3 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)]"
                >
                  <p className="text-[11px] font-semibold text-[var(--ts-text-muted)]">
                    {cat.shortLabel}
                  </p>
                  <p className="text-sm font-extrabold tabular-nums mt-0.5">
                    {formatMoney(sum, activeTrip.currency)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
