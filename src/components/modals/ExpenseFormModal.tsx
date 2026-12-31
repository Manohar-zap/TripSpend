import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ImagePlus, Trash2 } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { CATEGORIES } from '../../lib/categories';
import { CURRENCY_MAP, formatMoney } from '../../lib/currencies';
import { calculateSplitParticipants, getExpensePayers } from '../../lib/finance';
import { cn, makeId, round2 } from '../../lib/utils';
import type { Expense, ExpenseCategory, ExpensePayer, SplitMethod } from '../../types';
import { CategoryIcon } from '../CategoryIcons';
import { Avatar, Modal } from '../ui/Primitives';

interface ExpenseFormModalProps {
  open: boolean;
  onClose: () => void;
  editingExpense?: Expense | null;
}

const SPLIT_METHODS: { id: SplitMethod; label: string; hint: string }[] = [
  { id: 'equal', label: 'Equal', hint: 'Divide equally' },
  { id: 'custom', label: 'Custom', hint: 'Exact amounts' },
  { id: 'percentage', label: 'Percent %', hint: 'Sum to 100%' },
  { id: 'shares', label: 'Shares', hint: 'By weight (1x, 2x)' },
];

export function ExpenseFormModal({ open, onClose, editingExpense }: ExpenseFormModalProps) {
  const { activeTrip, tripMembers, addExpense, updateExpense, pushToast } = useTripSpend();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [paidByMemberId, setPaidByMemberId] = useState('');
  const [multiPayer, setMultiPayer] = useState(false);
  const [payerAmounts, setPayerAmounts] = useState<Record<string, string>>({});
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customValues, setCustomValues] = useState<Record<string, number>>({});
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>();
  const [receiptName, setReceiptName] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef(makeId('ekey'));

  useEffect(() => {
    if (!open) return;
    idempotencyKeyRef.current = makeId('ekey');
    setFormError(null);

    if (editingExpense) {
      setTitle(editingExpense.title);
      setDescription(editingExpense.description);
      setAmountStr(String(editingExpense.amount));
      setCategory(editingExpense.category);
      const existingPayers = getExpensePayers(editingExpense);
      setPaidByMemberId(editingExpense.paidByMemberId);
      setMultiPayer(existingPayers.length > 1);
      const pMap: Record<string, string> = {};
      for (const p of existingPayers) {
        pMap[p.memberId] = String(p.amountPaid);
      }
      setPayerAmounts(pMap);
      setExpenseDate(editingExpense.expenseDate);
      setNotes(editingExpense.notes ?? '');
      setSplitMethod(editingExpense.splitMethod);
      setSelectedIds(editingExpense.participants.map((p) => p.memberId));
      const vals: Record<string, number> = {};
      for (const p of editingExpense.participants) {
        if (editingExpense.splitMethod === 'percentage') vals[p.memberId] = p.percentage ?? 0;
        else if (editingExpense.splitMethod === 'shares') vals[p.memberId] = p.shares ?? 1;
        else vals[p.memberId] = p.shareAmount;
      }
      setCustomValues(vals);
      setReceiptDataUrl(editingExpense.receiptDataUrl);
      setReceiptName(editingExpense.receiptName);
    } else {
      setTitle('');
      setDescription('');
      setAmountStr('');
      setCategory('food');
      setPaidByMemberId(tripMembers[0]?.id ?? '');
      setMultiPayer(false);
      setPayerAmounts({});
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setNotes('');
      setSplitMethod('equal');
      const allIds = tripMembers.map((m) => m.id);
      setSelectedIds(allIds);
      const defaults: Record<string, number> = {};
      for (const id of allIds) defaults[id] = 1;
      setCustomValues(defaults);
      setReceiptDataUrl(undefined);
      setReceiptName(undefined);
    }
  }, [open, editingExpense, tripMembers]);

  const numericAmount = Number(amountStr) || 0;
  const currency = activeTrip?.currency ?? 'INR';
  const currencySymbol = CURRENCY_MAP[currency].symbol;

  const switchSplitMethod = (next: SplitMethod) => {
    setSplitMethod(next);
    const count = Math.max(1, selectedIds.length);
    const nextVals: Record<string, number> = {};
    if (next === 'percentage') {
      const base = Math.floor(10000 / count) / 100;
      const rem = round2(100 - base * count);
      selectedIds.forEach((id, i) => {
        nextVals[id] = i === 0 ? round2(base + rem) : base;
      });
    } else if (next === 'custom') {
      const base = Math.floor((numericAmount * 100) / count) / 100;
      const rem = round2(numericAmount - base * count);
      selectedIds.forEach((id, i) => {
        nextVals[id] = i === 0 ? round2(base + rem) : base;
      });
    } else if (next === 'shares') {
      selectedIds.forEach((id) => {
        nextVals[id] = 1;
      });
    }
    setCustomValues(nextVals);
  };

  const toggleMember = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // Keep at least one member
        return prev.filter((item) => item !== id);
      }
      setCustomValues((vals) => ({
        ...vals,
        [id]: splitMethod === 'shares' ? 1 : 0,
      }));
      return [...prev, id];
    });
  };

  const splitPreview = useMemo(
    () => calculateSplitParticipants(numericAmount, splitMethod, selectedIds, customValues),
    [numericAmount, splitMethod, selectedIds, customValues]
  );

  const payerSum = useMemo(
    () =>
      round2(
        tripMembers.reduce((sum, m) => sum + Math.max(0, Number(payerAmounts[m.id]) || 0), 0)
      ),
    [tripMembers, payerAmounts]
  );

  const payerDiff = round2(numericAmount - payerSum);

  const splitPayersEvenly = () => {
    if (numericAmount <= 0 || tripMembers.length === 0) return;
    const base = Math.floor((numericAmount * 100) / tripMembers.length) / 100;
    const rem = round2(numericAmount - base * tripMembers.length);
    const next: Record<string, string> = {};
    tripMembers.forEach((m, i) => {
      next[m.id] = String(i === 0 ? round2(base + rem) : base);
    });
    setPayerAmounts(next);
  };

  const handleToggleMultiPayer = (enable: boolean) => {
    setMultiPayer(enable);
    if (enable) {
      const currentTotal = tripMembers.reduce(
        (sum, m) => sum + (Number(payerAmounts[m.id]) || 0),
        0
      );
      if (currentTotal <= 0 && numericAmount > 0 && paidByMemberId) {
        setPayerAmounts({ [paidByMemberId]: String(numericAmount) });
      }
    }
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast('Please select an image file for the receipt.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      pushToast('Receipt image must be under 2 MB in local mode.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setReceiptDataUrl(String(reader.result));
      setReceiptName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Please enter an expense title.');
      return;
    }
    if (numericAmount <= 0) {
      setFormError('Please enter a valid positive amount.');
      return;
    }

    let resolvedPayers: ExpensePayer[] = [];
    let primaryPayer = paidByMemberId;

    if (multiPayer) {
      resolvedPayers = tripMembers
        .map((m) => ({
          memberId: m.id,
          amountPaid: round2(Number(payerAmounts[m.id]) || 0),
        }))
        .filter((p) => p.amountPaid > 0);
      if (resolvedPayers.some((p) => p.amountPaid < 0)) {
        setFormError('Paid amounts cannot be negative.');
        return;
      }
      if (resolvedPayers.length === 0) {
        setFormError('Enter who paid for this expense.');
        return;
      }
      if (Math.abs(payerDiff) > 0.01) {
        setFormError(
          `Paid amounts sum to ${formatMoney(payerSum, currency)} instead of ${formatMoney(numericAmount, currency)}.`
        );
        return;
      }
      primaryPayer = [...resolvedPayers].sort((a, b) => b.amountPaid - a.amountPaid)[0].memberId;
    } else {
      if (!paidByMemberId) {
        setFormError('Please choose who paid this expense.');
        return;
      }
      resolvedPayers = [{ memberId: paidByMemberId, amountPaid: round2(numericAmount) }];
    }

    if (splitPreview.error) {
      setFormError(splitPreview.error);
      return;
    }
    setFormError(null);

    const payload = {
      title: title.trim(),
      description: description.trim(),
      amount: numericAmount,
      category,
      paidByMemberId: primaryPayer,
      payers: resolvedPayers,
      splitMethod,
      participants: splitPreview.participants,
      expenseDate,
      notes: notes.trim() || undefined,
      receiptDataUrl,
      receiptName,
      idempotencyKey: idempotencyKeyRef.current,
    };

    const res = editingExpense
      ? updateExpense(editingExpense.id, payload)
      : addExpense(payload);

    if (!res.ok) {
      setFormError(res.error ?? 'Could not save expense.');
      return;
    }
    onClose();
  };

  if (!activeTrip) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? 'Edit Expense' : 'Add Expense'}
      subtitle={`${activeTrip.name} · ${activeTrip.currency}`}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {formError && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs font-semibold">
            {formError}
          </div>
        )}

        {/* Prominent amount input */}
        <div className="rounded-2xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] p-4 flex items-center gap-3">
          <span className="text-2xl font-extrabold text-[#44C47D]">{currencySymbol}</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            required
            className="w-full bg-transparent text-3xl font-extrabold tabular-nums text-[var(--ts-text)] placeholder:text-[var(--ts-text-muted)]/50 focus:outline-none"
          />
          <span className="px-2.5 py-1 rounded-full bg-[var(--ts-surface)] text-[11px] font-bold text-[var(--ts-text-muted)] shrink-0">
            {currency}
          </span>
        </div>

        {/* Title & description */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Bistro Dinner"
              required
              maxLength={120}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note (e.g., Croissant & coffee)"
              maxLength={160}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            />
          </div>
        </div>

        {/* Category picker grid */}
        <div>
          <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1.5">
            Category
          </label>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 p-2 rounded-xl border text-[11px] font-semibold transition cursor-pointer',
                    active
                      ? 'border-white text-white shadow-md scale-[1.02]'
                      : 'border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-hover)]'
                  )}
                  style={active ? { backgroundColor: cat.cardBg } : undefined}
                >
                  <CategoryIcon category={cat.id} className="w-4 h-4" />
                  <span className="truncate max-w-full">{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Paid by (Single or Multiple) & Date */}
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[var(--ts-text-secondary)]">
                  Paid By *
                </label>
                {tripMembers.length > 1 && (
                  <div className="inline-flex rounded-lg bg-[var(--ts-surface-2)] border border-[var(--ts-border)] p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleMultiPayer(false)}
                      className={cn(
                        'px-2 py-0.5 rounded-md transition cursor-pointer',
                        !multiPayer ? 'bg-[#44C47D] text-white' : 'text-[var(--ts-text-muted)]'
                      )}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleMultiPayer(true)}
                      className={cn(
                        'px-2 py-0.5 rounded-md transition cursor-pointer',
                        multiPayer ? 'bg-[#44C47D] text-white' : 'text-[var(--ts-text-muted)]'
                      )}
                    >
                      Multiple
                    </button>
                  </div>
                )}
              </div>

              {!multiPayer ? (
                <select
                  value={paidByMemberId}
                  onChange={(e) => setPaidByMemberId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
                >
                  {tripMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[#44C47D]/35 text-xs font-bold tabular-nums text-[var(--ts-text)]">
                  Paid {formatMoney(payerSum, currency)} / {formatMoney(numericAmount, currency)}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
                Expense Date *
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
              />
            </div>
          </div>

          {multiPayer && (
            <div className="rounded-2xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)]">
                  Amount Paid by Each
                </span>
                <button
                  type="button"
                  onClick={splitPayersEvenly}
                  className="text-[11px] font-bold text-[#44C47D] hover:underline cursor-pointer"
                >
                  Split evenly
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {tripMembers.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--ts-surface)] border border-[var(--ts-border)]"
                  >
                    <Avatar name={m.name} color={m.color} size="xs" />
                    <span className="text-sm font-semibold flex-1 truncate">{m.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-xs font-bold text-[var(--ts-text-muted)]">
                        {currencySymbol}
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0"
                        value={payerAmounts[m.id] ?? ''}
                        onChange={(e) =>
                          setPayerAmounts((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        aria-label={`Amount paid by ${m.name}`}
                        className="w-24 px-2.5 py-1.5 rounded-lg bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-right text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
                      />
                    </div>
                  </div>
                ))}
              </div>
              {numericAmount > 0 && (
                <p
                  className={cn(
                    'text-[11px] font-semibold mt-2 tabular-nums',
                    Math.abs(payerDiff) <= 0.01 ? 'text-[#44C47D]' : 'text-amber-400'
                  )}
                >
                  {Math.abs(payerDiff) <= 0.01
                    ? `✓ Total paid matches ${formatMoney(numericAmount, currency)}`
                    : payerDiff > 0
                      ? `${formatMoney(payerDiff, currency)} remaining to assign`
                      : `${formatMoney(Math.abs(payerDiff), currency)} over the expense total`}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Split Method Tabs */}
        <div className="rounded-2xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)]">
              Split Method
            </span>
            <span className="text-[11px] font-semibold text-[#44C47D]">
              {selectedIds.length} selected
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5 mb-3">
            {SPLIT_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => switchSplitMethod(m.id)}
                className={cn(
                  'py-2 px-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer text-center',
                  splitMethod === m.id
                    ? 'bg-[#44C47D] text-white shadow-sm'
                    : 'bg-[var(--ts-surface)] text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-hover)]'
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Participant rows */}
          <div className="flex flex-col gap-2">
            {tripMembers.map((member) => {
              const checked = selectedIds.includes(member.id);
              const computedShare =
                splitPreview.participants.find((p) => p.memberId === member.id)?.shareAmount ?? 0;

              return (
                <div
                  key={member.id}
                  className={cn(
                    'flex items-center gap-2.5 p-2 rounded-xl border transition',
                    checked
                      ? 'bg-[var(--ts-surface)] border-[#44C47D]/35'
                      : 'bg-transparent border-[var(--ts-border)] opacity-60'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleMember(member.id)}
                    className={cn(
                      'w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition cursor-pointer',
                      checked
                        ? 'bg-[#44C47D] border-[#44C47D] text-white'
                        : 'border-[var(--ts-border-strong)] bg-transparent'
                    )}
                    aria-label={`Toggle ${member.name}`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </button>

                  <Avatar name={member.name} color={member.color} size="xs" />
                  <span className="text-sm font-semibold flex-1 truncate">{member.name}</span>

                  {checked && splitMethod !== 'equal' && (
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        step={splitMethod === 'shares' ? '0.5' : '0.01'}
                        min="0"
                        value={customValues[member.id] ?? ''}
                        onChange={(e) =>
                          setCustomValues((prev) => ({
                            ...prev,
                            [member.id]: Number(e.target.value),
                          }))
                        }
                        className="w-20 px-2 py-1 rounded-lg bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-right text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
                      />
                      <span className="text-[11px] font-bold text-[var(--ts-text-muted)] w-5">
                        {splitMethod === 'percentage'
                          ? '%'
                          : splitMethod === 'shares'
                            ? 'sh'
                            : currencySymbol}
                      </span>
                    </div>
                  )}

                  <span className="text-xs font-extrabold tabular-nums text-[#44C47D] min-w-[60px] text-right">
                    {checked ? formatMoney(computedShare, currency) : '—'}
                  </span>
                </div>
              );
            })}
          </div>

          {splitPreview.error && numericAmount > 0 && (
            <p className="text-[11px] font-semibold text-amber-400 mt-2">{splitPreview.error}</p>
          )}
        </div>

        {/* Receipt upload & notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Notes / Remarks
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional receipt details or reminders..."
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Receipt Image
            </label>
            {receiptDataUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-[var(--ts-border)] h-[66px] flex items-center gap-2.5 bg-[var(--ts-surface-2)] px-2">
                <img
                  src={receiptDataUrl}
                  alt="Receipt preview"
                  className="w-12 h-12 rounded-lg object-cover shrink-0"
                />
                <span className="text-xs font-medium truncate flex-1">
                  {receiptName ?? 'receipt.jpg'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReceiptDataUrl(undefined);
                    setReceiptName(undefined);
                  }}
                  className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                  aria-label="Remove receipt"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="h-[66px] rounded-xl border border-dashed border-[var(--ts-border-strong)] bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] flex items-center justify-center gap-2 text-xs font-semibold text-[var(--ts-text-muted)] cursor-pointer transition">
                <ImagePlus className="w-4 h-4 text-[#44C47D]" />
                <span>Upload bill photo (≤2MB)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleReceiptUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        {/* Actions (sticky at bottom of scroll body so Save is always reachable) */}
        <div
          className="sticky bottom-0 -mx-5 -mb-4 px-5 pt-3 bg-[var(--ts-surface)]/95 backdrop-blur-sm flex items-center justify-end gap-2.5 border-t border-[var(--ts-border)]"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] text-sm font-bold transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-[#2DB668] to-[#4BD387] hover:brightness-105 text-white text-sm font-bold shadow-lg shadow-emerald-500/20 transition cursor-pointer"
          >
            {editingExpense ? 'Save Changes' : 'Add Expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
