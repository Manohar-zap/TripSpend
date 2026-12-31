import { useMemo, useState } from 'react';
import { Filter, Plus, RotateCcw, Search } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { CATEGORIES } from '../../lib/categories';
import { formatMoney } from '../../lib/currencies';
import { getExpensePayers } from '../../lib/finance';
import type { Expense, ExpenseCategory } from '../../types';
import { ExpenseGroupList } from '../expenses/ExpenseGroupList';

interface ExpensesViewProps {
  onSelectExpense: (expense: Expense) => void;
  onAddExpense: () => void;
}

export function ExpensesView({ onSelectExpense, onAddExpense }: ExpensesViewProps) {
  const { activeTrip, tripExpenses, tripMembers } = useTripSpend();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | 'all'>('all');
  const [memberId, setMemberId] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');
  const [showFilters, setShowFilters] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 640
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const min = minAmount ? Number(minAmount) : -Infinity;
    const max = maxAmount ? Number(maxAmount) : Infinity;

    const list = tripExpenses.filter((exp) => {
      if (q && !`${exp.title} ${exp.description} ${exp.notes ?? ''}`.toLowerCase().includes(q)) {
        return false;
      }
      if (category !== 'all' && exp.category !== category) return false;
      if (
        memberId !== 'all' &&
        !getExpensePayers(exp).some((p) => p.memberId === memberId) &&
        !exp.participants.some((p) => p.memberId === memberId)
      ) {
        return false;
      }
      if (dateFrom && exp.expenseDate < dateFrom) return false;
      if (dateTo && exp.expenseDate > dateTo) return false;
      if (exp.amount < min || exp.amount > max) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'oldest') return a.expenseDate.localeCompare(b.expenseDate);
      if (sortBy === 'highest') return b.amount - a.amount;
      if (sortBy === 'lowest') return a.amount - b.amount;
      return b.expenseDate.localeCompare(a.expenseDate) || b.createdAt.localeCompare(a.createdAt);
    });
  }, [tripExpenses, query, category, memberId, dateFrom, dateTo, minAmount, maxAmount, sortBy]);

  const filteredSum = filtered.reduce((sum, e) => sum + e.amount, 0);

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setMemberId('all');
    setDateFrom('');
    setDateTo('');
    setMinAmount('');
    setMaxAmount('');
    setSortBy('newest');
  };

  if (!activeTrip) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Expenses & Search</h2>
          <p className="text-xs text-[var(--ts-text-muted)] mt-0.5 tabular-nums">
            Showing {filtered.length} of {tripExpenses.length} expenses · Total{' '}
            <strong className="text-[#44C47D]">
              {formatMoney(filteredSum, activeTrip.currency)}
            </strong>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--ts-surface)] border border-[var(--ts-border)] text-xs font-bold cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5 text-[#44C47D]" /> Filters
          </button>
          <button
            type="button"
            onClick={onAddExpense}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#44C47D] hover:bg-[#34B36D] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--ts-text-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title, description, or notes..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-[var(--ts-surface)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
        />
      </div>

      {/* Advanced Filters */}
      {showFilters && (
        <div className="rounded-2xl bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory | 'all')}
            aria-label="Filter by category"
            className="px-3 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-xs font-semibold focus:outline-none"
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortLabel}
              </option>
            ))}
          </select>

          <select
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            aria-label="Filter by member"
            className="px-3 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-xs font-semibold focus:outline-none"
          >
            <option value="all">All members</option>
            {tripMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="px-3 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-xs font-medium"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="px-3 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-xs font-medium"
          />

          <div className="flex gap-1.5">
            <input
              type="number"
              min="0"
              placeholder="Min"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              className="w-1/2 px-2 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-xs font-medium tabular-nums"
            />
            <input
              type="number"
              min="0"
              placeholder="Max"
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
              className="w-1/2 px-2 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-xs font-medium tabular-nums"
            />
          </div>

          <div className="flex gap-1.5">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort expenses"
              className="flex-1 px-2.5 py-2 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-xs font-semibold"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="highest">Highest</option>
              <option value="lowest">Lowest</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="px-2.5 py-2 rounded-xl bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] text-[var(--ts-text-muted)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <ExpenseGroupList
        expenses={filtered}
        members={tripMembers}
        currency={activeTrip.currency}
        onSelectExpense={onSelectExpense}
        onAddExpense={onAddExpense}
        emptyTitle="No matching expenses"
        emptyDescription="Try clearing some filters or search terms to see more trip expenses."
      />
    </div>
  );
}
