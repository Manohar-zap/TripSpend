import { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Sparkles, Trash2 } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { formatMoney } from '../../lib/currencies';
import { cn, formatShortDate } from '../../lib/utils';
import { Avatar, EmptyState } from '../ui/Primitives';

export function SettlementsView() {
  const {
    activeTrip,
    tripMembers,
    balances,
    debtSuggestions,
    tripSettlements,
    recordSettlement,
    markSettlementCompleted,
    deleteSettlement,
    pushToast,
  } = useTripSpend();

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'completed' | 'pending'>('completed');

  if (!activeTrip) return null;

  const memberMap = new Map(tripMembers.map((m) => [m.id, m]));

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordSettlement({
      fromMemberId: fromId,
      toMemberId: toId,
      amount: Number(amount),
      paymentDate,
      notes,
      status,
    });
    if (res.ok) {
      setAmount('');
      setNotes('');
    } else {
      pushToast(res.error ?? 'Could not record settlement', 'error');
    }
  };

  const quickSettle = (fromMemberId: string, toMemberId: string, suggestedAmount: number) => {
    const res = recordSettlement({
      fromMemberId,
      toMemberId,
      amount: suggestedAmount,
      paymentDate: new Date().toISOString().slice(0, 10),
      notes: 'Quick settle via TripSpend',
      status: 'completed',
    });
    if (!res.ok) {
      pushToast(res.error ?? 'Already recorded', 'error');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">Settlements</h2>
        <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
          Simplified minimum-transfer plan so everyone gets settled with the fewest payments.
        </p>
      </div>

      {/* Balance overview cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {balances.map((b) => {
          const receives = b.netBalance > 0.01;
          const owes = b.netBalance < -0.01;
          return (
            <div
              key={b.member.id}
              className="rounded-2xl bg-[var(--ts-surface)] border border-[var(--ts-border)] p-3.5 shadow-[var(--ts-shadow-card)]"
            >
              <div className="flex items-center gap-2 mb-2">
                <Avatar name={b.member.name} color={b.member.color} size="xs" />
                <span className="text-xs font-bold truncate">{b.member.name}</span>
              </div>
              <p
                className={cn(
                  'text-lg font-extrabold tabular-nums',
                  receives && 'text-[#44C47D]',
                  owes && 'text-rose-400',
                  !receives && !owes && 'text-[var(--ts-text-muted)]'
                )}
              >
                {receives
                  ? `+${formatMoney(b.netBalance, activeTrip.currency)}`
                  : owes
                    ? `-${formatMoney(Math.abs(b.netBalance), activeTrip.currency)}`
                    : formatMoney(0, activeTrip.currency)}
              </p>
              <p className="text-[10px] font-semibold text-[var(--ts-text-muted)] mt-0.5">
                {receives ? 'Gets back' : owes ? 'Owes group' : 'All settled'}
              </p>
            </div>
          );
        })}
      </div>

      {/* Suggested Minimum Settlements */}
      <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="w-4 h-4 text-[#44C47D]" />
          <h3 className="text-sm font-bold">
            Who Owes Whom ({debtSuggestions.length}{' '}
            {debtSuggestions.length === 1 ? 'transfer' : 'transfers'})
          </h3>
        </div>

        {debtSuggestions.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="w-6 h-6" />}
            title="All squared up!"
            description="Nobody owes anything in this trip. Every member's balance is completely settled."
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            {debtSuggestions.map((d, idx) => (
              <div
                key={`${d.fromMember.id}_${d.toMember.id}_${idx}`}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={d.fromMember.name} color={d.fromMember.color} size="sm" />
                  <div className="flex items-center gap-1.5 text-sm font-bold min-w-0">
                    <span className="text-rose-400 truncate">{d.fromMember.name}</span>
                    <ArrowRight className="w-4 h-4 text-[var(--ts-text-muted)] shrink-0" />
                    <span className="text-[#44C47D] truncate">{d.toMember.name}</span>
                  </div>
                  <Avatar name={d.toMember.name} color={d.toMember.color} size="sm" />
                </div>

                <div className="flex items-center gap-3 ml-auto">
                  <span className="text-base font-extrabold tabular-nums">
                    {formatMoney(d.amount, activeTrip.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => quickSettle(d.fromMember.id, d.toMember.id, d.amount)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#44C47D] hover:bg-[#34B36D] text-white text-xs font-bold transition cursor-pointer"
                  >
                    Mark Paid
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Record Manual Settlement */}
      <form
        onSubmit={handleRecord}
        className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)] flex flex-col gap-3"
      >
        <h3 className="text-sm font-bold">Record Repayment</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={fromId}
            onChange={(e) => setFromId(e.target.value)}
            required
            className="px-3 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold truncate"
          >
            <option value="">Sender (pays) *</option>
            {tripMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            value={toId}
            onChange={(e) => setToId(e.target.value)}
            required
            className="px-3 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold truncate"
          >
            <option value="">Receiver (gets) *</option>
            {tripMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount *"
            required
            className="px-3 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-bold tabular-nums"
          />

          <input
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            required
            className="px-3 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2.5">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Payment note (e.g., UPI Ref / Bank transfer / Cash)"
            className="px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'completed' | 'pending')}
            className="px-3 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold"
          >
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
          </select>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#44C47D] hover:bg-[#34B36D] text-white text-sm font-bold cursor-pointer"
          >
            Save Payment
          </button>
        </div>
      </form>

      {/* Settlement History */}
      <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
        <h3 className="text-sm font-bold mb-3">
          Settlement History ({tripSettlements.length})
        </h3>
        {tripSettlements.length === 0 ? (
          <p className="text-xs text-[var(--ts-text-muted)]">No settlements recorded yet.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {tripSettlements.map((s) => {
              const from = memberMap.get(s.fromMemberId);
              const to = memberMap.get(s.toMemberId);
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold">
                      {from?.name ?? 'Member'} → {to?.name ?? 'Member'}
                    </p>
                    <p className="text-xs text-[var(--ts-text-muted)]">
                      {formatShortDate(s.paymentDate)}
                      {s.notes ? ` · ${s.notes}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-extrabold tabular-nums text-[#44C47D]">
                      {formatMoney(s.amount, activeTrip.currency)}
                    </span>
                    {s.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => markSettlementCompleted(s.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold cursor-pointer"
                      >
                        <Clock className="w-3 h-3" /> Complete
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" /> Paid
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteSettlement(s.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/20 text-[var(--ts-text-muted)] hover:text-rose-400 cursor-pointer"
                      title="Delete settlement"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
