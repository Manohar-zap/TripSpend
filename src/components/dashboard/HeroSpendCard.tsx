import { useState } from 'react';
import {
  ChevronDown,
  FileSpreadsheet,
  MoreHorizontal,
  Pencil,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { CURRENCIES, CURRENCY_MAP, formatMoney } from '../../lib/currencies';
import { cn } from '../../lib/utils';
import type { CurrencyCode, Trip, TripMember } from '../../types';
import { Avatar } from '../ui/Primitives';

interface HeroSpendCardProps {
  trip: Trip;
  totalSpent: number;
  remainingBudget: number;
  budgetUtilization: number;
  members: TripMember[];
  expenseCount: number;
  onChangeCurrency: (code: CurrencyCode) => void;
  onEditTrip: () => void;
  onExportCsv: () => void;
  onInviteMember: () => void;
  onOpenSettlements: () => void;
}

export function HeroSpendCard({
  trip,
  totalSpent,
  remainingBudget,
  budgetUtilization,
  members,
  expenseCount,
  onChangeCurrency,
  onEditTrip,
  onExportCsv,
  onInviteMember,
  onOpenSettlements,
}: HeroSpendCardProps) {
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const info = CURRENCY_MAP[trip.currency];
  const isOverBudget = trip.budget > 0 && remainingBudget < 0;
  const clampedPct = Math.min(100, Math.max(0, budgetUtilization));

  return (
    <section
      className="hero-emerald-card rounded-[28px] p-5 sm:p-6 text-white select-none"
      aria-label="Total trip expenses"
    >
      {/* Decorative soft bokeh bubbles mirroring the reference screenshot */}
      <div className="hero-bokeh w-16 h-16 right-[14%] bottom-[-14px]" />
      <div className="hero-bokeh w-10 h-10 right-[24%] top-[28%]" />
      <div className="hero-bokeh w-5 h-5 left-[44%] top-[18%]" />
      <div className="hero-bokeh-soft w-28 h-28 right-[-24px] top-[16%]" />
      <div className="hero-bokeh-soft w-20 h-20 left-[18%] bottom-[-24px]" />
      <div className="hero-bokeh w-4 h-4 left-[62%] bottom-[22%]" />
      <div className="hero-bokeh-soft w-8 h-8 right-[32%] bottom-[16%]" />

      {/* Top row: currency selector pill + overflow menu button */}
      <div className="relative z-20 flex items-center justify-between gap-3">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setCurrencyOpen((v) => !v);
              setMenuOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/25 hover:bg-white/35 backdrop-blur-md text-xs font-bold tracking-wide text-white transition cursor-pointer"
          >
            <span>
              {info.code} ({info.symbol})
            </span>
            <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', currencyOpen && 'rotate-180')} />
          </button>

          {currencyOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setCurrencyOpen(false)} />
              <div className="absolute left-0 mt-2 w-48 rounded-2xl bg-[var(--ts-surface)] text-[var(--ts-text)] border border-[var(--ts-border-strong)] shadow-2xl p-1.5 z-20">
                {CURRENCIES.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      onChangeCurrency(c.code);
                      setCurrencyOpen(false);
                    }}
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer',
                      c.code === trip.currency
                        ? 'bg-[#44C47D]/20 text-[#44C47D]'
                        : 'hover:bg-[var(--ts-surface-2)]'
                    )}
                  >
                    <span>{c.name}</span>
                    <span className="font-bold">
                      {c.code} ({c.symbol})
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Member stack preview */}
          <button
            type="button"
            onClick={onInviteMember}
            className="hidden sm:flex items-center -space-x-2.5 hover:scale-[1.03] transition cursor-pointer mr-1"
            title="Manage trip members"
          >
            {members.slice(0, 4).map((m) => (
              <Avatar
                key={m.id}
                name={m.name}
                color={m.color}
                size="sm"
                className="ring-2 ring-emerald-500/85"
              />
            ))}
            {members.length > 4 && (
              <span className="w-8 h-8 rounded-full bg-white/30 text-[11px] font-bold flex items-center justify-center ring-2 ring-emerald-500/85">
                +{members.length - 4}
              </span>
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((v) => !v);
                setCurrencyOpen(false);
              }}
              aria-label="Trip options"
              className="w-9 h-9 rounded-full bg-white/95 hover:bg-white text-emerald-700 flex items-center justify-center shadow-md transition cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 mt-2 w-48 rounded-2xl bg-[var(--ts-surface)] text-[var(--ts-text)] border border-[var(--ts-border-strong)] shadow-2xl p-1.5 z-20">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditTrip();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[var(--ts-surface-2)] transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#44C47D]" /> Edit trip & budget
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onInviteMember();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[var(--ts-surface-2)] transition cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-sky-400" /> Invite friends
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettlements();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[var(--ts-surface-2)] transition cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5 text-amber-400" /> View settlements
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onExportCsv();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[var(--ts-surface-2)] transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-purple-400" /> Export CSV
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main total figure */}
      <div className="relative z-10 mt-5 sm:mt-7">
        <p className="text-[14px] sm:text-[15px] font-medium text-white/95">Total Expenses</p>
        <div className="flex flex-wrap items-baseline justify-between gap-2.5 mt-1">
          <h1 className="text-[38px] sm:text-[52px] font-extrabold leading-none tracking-tight tabular-nums drop-shadow-sm break-all">
            {formatMoney(totalSpent, trip.currency)}
          </h1>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/15 backdrop-blur-sm text-[11px] sm:text-xs font-semibold text-white/95 tabular-nums whitespace-nowrap">
            {expenseCount} {expenseCount === 1 ? 'expense' : 'expenses'} · {members.length} members
          </span>
        </div>
      </div>

      {/* Subtle budget utilization progress strip */}
      {trip.budget > 0 && (
        <div className="relative z-10 mt-5 pt-3.5 border-t border-white/20">
          <div className="flex items-center justify-between text-xs font-semibold text-white/95 mb-1.5 tabular-nums">
            <span>
              {budgetUtilization}% of {formatMoney(trip.budget, trip.currency)} budget
            </span>
            <span className={cn(isOverBudget && 'px-2 py-0.5 rounded-full bg-rose-600/80 text-white')}>
              {isOverBudget
                ? `${formatMoney(Math.abs(remainingBudget), trip.currency)} over`
                : `${formatMoney(remainingBudget, trip.currency)} left`}
            </span>
          </div>
          <div className="h-2 rounded-full bg-black/18 overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                isOverBudget ? 'bg-rose-300' : 'bg-white'
              )}
              style={{ width: `${clampedPct}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
