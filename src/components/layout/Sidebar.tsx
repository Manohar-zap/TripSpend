import {
  ArrowLeftRight,
  BarChart3,
  ChevronDown,
  Cloud,
  FileSpreadsheet,
  Home,
  Luggage,
  Moon,
  Plus,
  ReceiptText,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { formatMoney } from '../../lib/currencies';
import { cn } from '../../lib/utils';
import type { NavTab } from '../../types';
import { Avatar } from '../ui/Primitives';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  onAddExpense: () => void;
  onOpenNewTrip: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'trips', label: 'Trips', icon: Luggage },
  { id: 'expenses', label: 'Expenses', icon: ReceiptText },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'settlements', label: 'Settlements', icon: ArrowLeftRight },
  { id: 'reports', label: 'Reports & CSV', icon: FileSpreadsheet },
  { id: 'profile', label: 'Profile', icon: User },
];

export function Sidebar({ activeTab, onSelect, onAddExpense, onOpenNewTrip }: SidebarProps) {
  const {
    state,
    activeTrip,
    selectTrip,
    debtSuggestions,
    toggleTheme,
    isSupabaseReady,
  } = useTripSpend();

  return (
    <aside className="hidden lg:flex flex-col w-[268px] shrink-0 h-screen sticky top-0 bg-[var(--ts-dock)] border-r border-[var(--ts-border)] px-4 py-5 justify-between no-print">
      <div className="flex flex-col gap-5 overflow-y-auto thin-scroll pr-1">
        {/* Brand mark */}
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#4BD387] to-[#239C59] flex items-center justify-center shadow-lg shadow-emerald-500/25">
              <Luggage className="w-5 h-5 text-white" strokeWidth={2.2} />
            </div>
            <div>
              <p className="font-extrabold text-[17px] leading-none tracking-tight">TripSpend</p>
              <p className="text-[11px] text-[var(--ts-text-muted)] font-medium mt-0.5">
                Group Travel Finance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="w-8 h-8 rounded-xl bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)] flex items-center justify-center text-[var(--ts-text-secondary)] border border-[var(--ts-border)] transition cursor-pointer"
          >
            {state.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Active trip switcher */}
        <div className="rounded-2xl bg-[var(--ts-surface)] border border-[var(--ts-border)] p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ts-text-muted)]">
              Active Trip
            </span>
            <button
              type="button"
              onClick={onOpenNewTrip}
              className="text-[11px] font-semibold text-[#44C47D] hover:underline cursor-pointer"
            >
              + New
            </button>
          </div>
          <div className="relative">
            <select
              value={activeTrip?.id ?? ''}
              onChange={(e) => selectTrip(e.target.value)}
              aria-label="Select active trip"
              style={{ appearance: 'none', WebkitAppearance: 'none', backgroundImage: 'none' }}
              className="w-full appearance-none bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl px-3 py-2 pr-8 text-sm font-bold text-[var(--ts-text)] truncate focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50 cursor-pointer"
            >
              {state.trips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.name} · {trip.currency}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[var(--ts-text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          {activeTrip && (
            <div className="flex items-center justify-between mt-2 text-[11px] text-[var(--ts-text-muted)]">
              <span className="truncate">
                {activeTrip.destination && activeTrip.destination !== activeTrip.name
                  ? activeTrip.destination
                  : `${activeTrip.status === 'active' ? 'Active trip' : activeTrip.status}`}
              </span>
              {activeTrip.budget > 0 && (
                <span className="font-semibold text-[var(--ts-text-secondary)] shrink-0 ml-2 tabular-nums">
                  {formatMoney(activeTrip.budget, activeTrip.currency, { compact: true })} budget
                </span>
              )}
            </div>
          )}
        </div>

        {/* Primary Add Expense CTA */}
        <button
          type="button"
          onClick={onAddExpense}
          className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#2DB668] to-[#4AD183] hover:brightness-105 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={2.8} />
          Add Expense
        </button>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                className={cn(
                  'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer',
                  isActive
                    ? 'bg-[#44C47D]/15 text-[#44C47D] border border-[#44C47D]/30'
                    : 'text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface)] hover:text-[var(--ts-text)] border border-transparent'
                )}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.4 : 1.9} />
                  {label}
                </span>
                {id === 'settlements' && debtSuggestions.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 tabular-nums">
                    {debtSuggestions.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Cloud Badge + User Profile */}
      <div className="pt-4 border-t border-[var(--ts-border)] flex flex-col gap-2.5">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--ts-surface)] text-[11px] font-medium text-[var(--ts-text-muted)]">
          <Cloud className={cn('w-3.5 h-3.5', isSupabaseReady ? 'text-emerald-400' : 'text-sky-400')} />
          <span className="truncate">
            {isSupabaseReady ? 'Supabase Cloud Sync Live' : 'Local Mode · Cloud Ready'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelect('profile')}
          className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-[var(--ts-surface)] transition text-left cursor-pointer"
        >
          <Avatar name={state.currentUser.name} size="sm" color="#44C47D" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold truncate">{state.currentUser.name}</p>
            <p className="text-[11px] text-[var(--ts-text-muted)] truncate">
              {state.currentUser.email}
            </p>
          </div>
        </button>
      </div>
    </aside>
  );
}
