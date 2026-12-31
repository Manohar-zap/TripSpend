import { useState } from 'react';
import { Calendar, Pencil, Trash2 } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { CATEGORY_MAP } from '../../lib/categories';
import { formatMoney } from '../../lib/currencies';
import { getExpensePayers } from '../../lib/finance';
import { formatExpenseDateHeader } from '../../lib/utils';
import type { Expense } from '../../types';
import { CategoryIcon } from '../CategoryIcons';
import { Avatar, ConfirmDialog, Modal } from '../ui/Primitives';

interface ExpenseDetailModalProps {
  expense: Expense | null;
  onClose: () => void;
  onEdit: (expense: Expense) => void;
}

export function ExpenseDetailModal({ expense, onClose, onEdit }: ExpenseDetailModalProps) {
  const { activeTrip, tripMembers, deleteExpense } = useTripSpend();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!expense || !activeTrip) return null;

  const cat = CATEGORY_MAP[expense.category];
  const memberMap = new Map(tripMembers.map((m) => [m.id, m]));
  const payers = getExpensePayers(expense);
  const payer = memberMap.get(payers[0]?.memberId ?? expense.paidByMemberId);

  return (
    <>
      <Modal
        open={Boolean(expense)}
        onClose={onClose}
        title={expense.title}
        subtitle={cat.label}
        maxWidth="max-w-md"
      >
        <div className="flex flex-col gap-4">
          {/* Header summary */}
          <div className="rounded-2xl p-4 flex items-center justify-between gap-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)]">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md"
                style={{ backgroundColor: cat.cardBg }}
              >
                <CategoryIcon category={expense.category} className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--ts-text-muted)]">Total Amount</p>
                <p className="text-2xl font-extrabold tabular-nums text-[var(--ts-text)]">
                  {formatMoney(expense.amount, activeTrip.currency)}
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#44C47D]/15 text-[#44C47D] text-xs font-bold capitalize shrink-0">
              {expense.splitMethod} split
            </span>
          </div>

          {expense.description && (
            <p className="text-sm text-[var(--ts-text-secondary)]">{expense.description}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] p-3">
              <span className="text-[var(--ts-text-muted)] font-semibold block mb-1">
                Paid by{payers.length > 1 ? ` (${payers.length} people)` : ''}
              </span>
              {payers.length === 1 ? (
                <div className="flex items-center gap-2 font-bold text-[var(--ts-text)]">
                  <Avatar name={payer?.name ?? '?'} color={payer?.color} size="xs" />
                  <span className="truncate">{payer?.name ?? 'Unknown'}</span>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 mt-1">
                  {payers.map((entry) => {
                    const mem = memberMap.get(entry.memberId);
                    return (
                      <div key={entry.memberId} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 font-bold text-[var(--ts-text)]">
                          <Avatar name={mem?.name ?? '?'} color={mem?.color} size="xs" />
                          <span className="truncate">{mem?.name ?? 'Member'}</span>
                        </div>
                        <span className="font-extrabold tabular-nums text-[#44C47D]">
                          {formatMoney(entry.amountPaid, activeTrip.currency)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] p-3">
              <span className="text-[var(--ts-text-muted)] font-semibold block mb-1">Date</span>
              <div className="flex items-center gap-1.5 font-bold text-[var(--ts-text)]">
                <Calendar className="w-3.5 h-3.5 text-[#44C47D]" />
                <span className="truncate">{formatExpenseDateHeader(expense.expenseDate)}</span>
              </div>
            </div>
          </div>

          {/* Participants breakdown */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)] mb-2">
              Split Breakdown ({expense.participants.length} members)
            </h4>
            <div className="rounded-2xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] divide-y divide-[var(--ts-border)] overflow-hidden">
              {expense.participants.map((part) => {
                const mem = memberMap.get(part.memberId);
                return (
                  <div
                    key={part.memberId}
                    className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={mem?.name ?? '?'} color={mem?.color} size="xs" />
                      <span className="font-semibold truncate">{mem?.name ?? 'Member'}</span>
                      {part.percentage !== undefined && (
                        <span className="text-[11px] text-[var(--ts-text-muted)]">
                          ({part.percentage}%)
                        </span>
                      )}
                      {part.shares !== undefined && (
                        <span className="text-[11px] text-[var(--ts-text-muted)]">
                          ({part.shares} sh)
                        </span>
                      )}
                    </div>
                    <span className="font-extrabold tabular-nums text-[#44C47D]">
                      {formatMoney(part.shareAmount, activeTrip.currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {expense.notes && (
            <div className="rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] p-3 text-xs">
              <span className="font-bold text-[var(--ts-text-muted)] block mb-1">Notes</span>
              <p className="text-[var(--ts-text-secondary)] leading-relaxed">{expense.notes}</p>
            </div>
          )}

          {expense.receiptDataUrl && (
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)] block mb-2">
                Receipt Attachment
              </span>
              <img
                src={expense.receiptDataUrl}
                alt={expense.receiptName ?? 'Receipt'}
                className="w-full max-h-60 object-contain rounded-2xl border border-[var(--ts-border)] bg-black/20"
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-[var(--ts-border)]">
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-xs font-bold transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> Delete
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(expense);
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#44C47D] hover:bg-[#34B36D] text-white text-xs font-bold transition cursor-pointer"
            >
              <Pencil className="w-4 h-4" /> Edit Expense
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete Expense?"
        message={`This will permanently remove "${expense.title}" and automatically recalculate all group balances.`}
        confirmLabel="Delete Expense"
        onConfirm={() => {
          deleteExpense(expense.id);
          onClose();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
