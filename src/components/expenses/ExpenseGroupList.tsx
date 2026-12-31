import { Calendar, Paperclip, ReceiptText } from 'lucide-react';
import { CATEGORY_MAP } from '../../lib/categories';
import { formatMoney } from '../../lib/currencies';
import { getExpensePayers } from '../../lib/finance';
import { formatExpenseDateHeader } from '../../lib/utils';
import type { CurrencyCode, Expense, TripMember } from '../../types';
import { CategoryIcon } from '../CategoryIcons';
import { EmptyState } from '../ui/Primitives';

interface ExpenseGroupListProps {
  expenses: Expense[];
  members: TripMember[];
  currency: CurrencyCode;
  onSelectExpense: (expense: Expense) => void;
  onAddExpense?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

/**
 * Date-grouped expense feed mirroring the uploaded UI design:
 * dark outer date container card with count badge + nested expense rows with square icon & green amount pill.
 */
export function ExpenseGroupList({
  expenses,
  members,
  currency,
  onSelectExpense,
  onAddExpense,
  emptyTitle = 'No expenses yet',
  emptyDescription = 'Tap the + button to log your first shared trip expense and split it fairly.',
}: ExpenseGroupListProps) {
  if (expenses.length === 0) {
    return (
      <EmptyState
        icon={<ReceiptText className="w-6 h-6" />}
        title={emptyTitle}
        description={emptyDescription}
        action={
          onAddExpense ? (
            <button
              type="button"
              onClick={onAddExpense}
              className="px-4 py-2 rounded-xl bg-[#44C47D] hover:bg-[#36B36E] text-white text-sm font-bold transition cursor-pointer"
            >
              Add First Expense
            </button>
          ) : undefined
        }
      />
    );
  }

  const memberMap = new Map(members.map((m) => [m.id, m]));

  // Group expenses by date preserving sorted order
  const groups: { date: string; items: Expense[] }[] = [];
  for (const expense of expenses) {
    const last = groups[groups.length - 1];
    if (last && last.date === expense.expenseDate) {
      last.items.push(expense);
    } else {
      groups.push({ date: expense.expenseDate, items: [expense] });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <article
          key={group.date}
          className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-3.5 sm:p-4 shadow-[var(--ts-shadow-card)]"
        >
          {/* Date header with calendar icon + circular count badge */}
          <div className="flex items-center justify-between px-1.5 mb-3">
            <div className="flex items-center gap-2.5 text-[var(--ts-text)]">
              <div className="w-7 h-7 rounded-lg bg-[var(--ts-surface-2)] flex items-center justify-center text-[var(--ts-text-muted)]">
                <Calendar className="w-3.5 h-3.5" />
              </div>
              <h3 className="text-[14px] font-bold tracking-tight">
                {formatExpenseDateHeader(group.date)}
              </h3>
            </div>
            <span className="min-w-[24px] h-6 px-2 rounded-full bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-[11px] font-bold text-[var(--ts-text-muted)] flex items-center justify-center tabular-nums">
              {group.items.length}
            </span>
          </div>

          {/* Nested expense rows */}
          <div className="flex flex-col gap-2.5">
            {group.items.map((exp) => {
              const cat = CATEGORY_MAP[exp.category];
              const payers = getExpensePayers(exp);
              const primaryPayer = memberMap.get(payers[0]?.memberId ?? exp.paidByMemberId);
              const payerLabel =
                payers.length > 1
                  ? `${primaryPayer?.name ?? 'Member'} +${payers.length - 1}`
                  : primaryPayer?.name ?? 'Member';
              const splitCount = exp.participants.length;

              return (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => onSelectExpense(exp)}
                  className="w-full flex items-center gap-3.5 p-3 sm:p-3.5 rounded-[18px] bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] border border-[var(--ts-border)] text-left transition active:scale-[0.995] cursor-pointer group"
                >
                  <div
                    className="w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 text-white shadow-sm transition-transform group-hover:scale-105"
                    style={{ backgroundColor: cat.badgeBg }}
                  >
                    <CategoryIcon category={exp.category} className="w-5 h-5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[15px] font-bold text-[var(--ts-text)] truncate">
                        {exp.title}
                      </p>
                      {exp.receiptDataUrl && (
                        <Paperclip
                          className="w-3.5 h-3.5 text-[var(--ts-text-muted)] shrink-0"
                          aria-label="Receipt attached"
                        />
                      )}
                    </div>
                    <p className="text-[12.5px] text-[var(--ts-text-muted)] truncate mt-0.5">
                      {exp.description || cat.label}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[var(--ts-text-muted)]">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: primaryPayer?.color ?? '#44C47D' }}
                      />
                      <span className="truncate">
                        Paid by <strong className="text-[var(--ts-text-secondary)] font-semibold">{payerLabel}</strong>
                      </span>
                      <span>·</span>
                      <span className="shrink-0 capitalize">
                        {exp.splitMethod === 'equal' ? `Split ${splitCount}` : `${exp.splitMethod} (${splitCount})`}
                      </span>
                    </div>
                  </div>

                  {/* Signature emerald rounded amount pill */}
                  <span
                    className="px-3.5 py-1.5 rounded-full text-[13.5px] font-extrabold tabular-nums shrink-0 shadow-sm"
                    style={{
                      backgroundColor: 'var(--ts-pill-bg)',
                      color: 'var(--ts-pill-text)',
                    }}
                  >
                    {formatMoney(exp.amount, currency)}
                  </span>
                </button>
              );
            })}
          </div>
        </article>
      ))}
    </div>
  );
}
