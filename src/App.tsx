import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Clock,
  FileSpreadsheet,
  Menu,
  Moon,
  Plus,
  Sun,
  User,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/auth/AuthScreen';
import { CategoryRail } from './components/dashboard/CategoryRail';
import { HeroSpendCard } from './components/dashboard/HeroSpendCard';
import { ExpenseGroupList } from './components/expenses/ExpenseGroupList';
import { BottomDock } from './components/layout/BottomDock';
import { NotificationsDrawer } from './components/layout/NotificationsDrawer';
import { Sidebar } from './components/layout/Sidebar';
import { ExpenseDetailModal } from './components/modals/ExpenseDetailModal';
import { ExpenseFormModal } from './components/modals/ExpenseFormModal';
import { TripFormModal } from './components/modals/TripFormModal';
import { Avatar, ToastContainer } from './components/ui/Primitives';
import { TripSpendProvider, useTripSpend } from './context/TripSpendContext';
import { CATEGORY_MAP } from './lib/categories';
import { formatMoney } from './lib/currencies';
import { getExpensePayers } from './lib/finance';
import { cn, csvEscape, downloadTextFile, formatRelativeTime } from './lib/utils';
import type { Expense, ExpenseCategory, NavTab, Trip } from './types';

const AnalyticsView = lazy(() =>
  import('./components/views/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const ExpensesView = lazy(() =>
  import('./components/views/ExpensesView').then((m) => ({ default: m.ExpensesView }))
);
const GroupsView = lazy(() =>
  import('./components/views/GroupsView').then((m) => ({ default: m.GroupsView }))
);
const ProfileView = lazy(() =>
  import('./components/views/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const ReportsView = lazy(() =>
  import('./components/views/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const SettlementsView = lazy(() =>
  import('./components/views/SettlementsView').then((m) => ({ default: m.SettlementsView }))
);
const TripsView = lazy(() =>
  import('./components/views/TripsView').then((m) => ({ default: m.TripsView }))
);

function ViewFallback() {
  return (
    <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-10 flex flex-col items-center justify-center gap-3">
      <div className="w-7 h-7 rounded-full border-2 border-[#44C47D]/30 border-t-[#44C47D] animate-spin" />
      <p className="text-xs font-semibold text-[var(--ts-text-muted)]">Loading view…</p>
    </div>
  );
}

function TripSpendShell() {
  const {
    state,
    activeTrip,
    tripMembers,
    tripExpenses,
    tripActivities,
    balances,
    debtSuggestions,
    totalSpent,
    remainingBudget,
    budgetUtilization,
    unreadCount,
    isCloudLoading,
    toasts,
    dismissToast,
    toggleTheme,
    selectTrip,
    setTripCurrency,
    joinTripByCode,
    pushToast,
  } = useTripSpend();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | 'all'>('all');
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [detailExpense, setDetailExpense] = useState<Expense | null>(null);
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Capture shareable ?join=CODE links on load, and redeem once authenticated
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (code) {
      sessionStorage.setItem('tripspend_pending_invite', code.trim().toUpperCase());
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!state.isAuthenticated || isCloudLoading) return;
    const pendingCode = sessionStorage.getItem('tripspend_pending_invite');
    if (!pendingCode) return;
    sessionStorage.removeItem('tripspend_pending_invite');
    void joinTripByCode(pendingCode).then((res) => {
      if (!res.ok) {
        pushToast(res.error ?? 'Invalid invite link', 'error');
      } else {
        pushToast(
          res.tripName ? `Joined trip "${res.tripName}" via invite link!` : 'Joined trip via invite link!'
        );
      }
    });
  }, [state.isAuthenticated, isCloudLoading, joinTripByCode, pushToast]);

  // Reset category filter when switching trips
  useEffect(() => {
    setSelectedCategory('all');
  }, [activeTrip?.id]);

  const filteredHomeExpenses = useMemo(() => {
    if (selectedCategory === 'all') return tripExpenses;
    return tripExpenses.filter((e) => e.category === selectedCategory);
  }, [tripExpenses, selectedCategory]);

  const handleOpenAddExpense = () => {
    if (!activeTrip) {
      setEditingTrip(null);
      setTripModalOpen(true);
      return;
    }
    setEditingExpense(null);
    setExpenseModalOpen(true);
  };

  const handleOpenEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpenseModalOpen(true);
  };

  const handleExportQuickCsv = () => {
    if (!activeTrip) return;
    const memberMap = new Map(tripMembers.map((m) => [m.id, m]));
    const header = 'Date,Title,Description,Category,Amount,Currency,Paid By,Split Method';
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
      ].join(',')
    );
    downloadTextFile(
      `TripSpend_${activeTrip.name.replace(/[^a-zA-Z0-9]+/g, '_')}.csv`,
      [header, ...rows].join('\n')
    );
    pushToast('CSV downloaded');
  };

  if (isCloudLoading) {
    return (
      <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)] flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-full border-3 border-[#44C47D]/30 border-t-[#44C47D] animate-spin" />
        <p className="text-sm font-semibold text-[var(--ts-text-muted)]">Loading TripSpend…</p>
      </div>
    );
  }

  if (!state.isAuthenticated) {
    return (
      <>
        <AuthScreen />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--ts-bg)] text-[var(--ts-text)] flex">
      {/* Desktop Left Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        onAddExpense={handleOpenAddExpense}
        onOpenNewTrip={() => {
          setEditingTrip(null);
          setTripModalOpen(true);
        }}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top App Bar (mirrors reference screenshot on mobile, stays sleek on desktop) */}
        <header
          className="sticky top-0 z-30 min-h-16 px-4 sm:px-6 flex items-center justify-between gap-3 bg-[var(--ts-bg)]/90 backdrop-blur-lg border-b border-[var(--ts-border)]/70 no-print"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-10 h-10 -ml-1 rounded-xl hover:bg-[var(--ts-surface)] active:scale-95 flex items-center justify-center text-[var(--ts-text)] cursor-pointer transition"
              aria-label="Open menu"
            >
              <Menu className="w-6 h-6" strokeWidth={2.2} />
            </button>
            <div className="hidden lg:block min-w-0">
              <p className="text-lg font-extrabold tracking-tight truncate">
                {activeTrip ? activeTrip.name : 'TripSpend'}
              </p>
              {activeTrip && (
                <p className="text-[11px] text-[var(--ts-text-muted)] truncate">
                  {activeTrip.destination && activeTrip.destination !== activeTrip.name
                    ? `${activeTrip.destination} · `
                    : ''}
                  {tripMembers.length} {tripMembers.length === 1 ? 'member' : 'members'}
                </p>
              )}
            </div>
          </div>

          {/* Centered title on mobile matching uploaded screenshot ("France") */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="lg:hidden text-[19px] font-extrabold tracking-tight truncate max-w-[55%] cursor-pointer"
            title="Switch trip"
          >
            {activeTrip ? activeTrip.name : 'TripSpend'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="lg:hidden w-10 h-10 rounded-xl bg-[var(--ts-surface)] border border-[var(--ts-border)] flex items-center justify-center text-[var(--ts-text-secondary)] active:scale-95 transition cursor-pointer"
              aria-label="Toggle theme"
            >
              {state.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative w-10 h-10 rounded-xl bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)] border border-[var(--ts-border)] flex items-center justify-center text-[var(--ts-text-secondary)] active:scale-95 cursor-pointer transition"
              aria-label="Notifications and activity"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-[var(--ts-bg)] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="hidden sm:flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)] border border-[var(--ts-border)] transition cursor-pointer"
            >
              <Avatar name={state.currentUser.name} size="xs" color="#44C47D" />
              <span className="text-xs font-bold">{state.currentUser.name}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Content + Optional Desktop Right Rail */}
        <main
          className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 pt-4 lg:pb-10 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5 sm:gap-6"
          style={{ paddingBottom: 'calc(6.5rem + env(safe-area-inset-bottom))' }}
        >
          <div className="min-w-0 flex flex-col gap-5">
            {activeTab === 'home' && activeTrip && (
              <>
                {/* Iconic Emerald Total Expenses Hero Card */}
                <HeroSpendCard
                  trip={activeTrip}
                  totalSpent={totalSpent}
                  remainingBudget={remainingBudget}
                  budgetUtilization={budgetUtilization}
                  members={tripMembers}
                  expenseCount={tripExpenses.length}
                  onChangeCurrency={(currency) => setTripCurrency(activeTrip.id, currency)}
                  onEditTrip={() => {
                    setEditingTrip(activeTrip);
                    setTripModalOpen(true);
                  }}
                  onExportCsv={handleExportQuickCsv}
                  onInviteMember={() => setActiveTab('groups')}
                  onOpenSettlements={() => setActiveTab('settlements')}
                />

                {/* Vibrant Horizontal Category Tiles */}
                <CategoryRail
                  expenses={tripExpenses}
                  currency={activeTrip.currency}
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                />

                {/* All Expenses Section Header */}
                <section aria-label="All expenses" className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-[20px] font-extrabold tracking-tight">
                        {selectedCategory === 'all'
                          ? 'All Expenses'
                          : `${CATEGORY_MAP[selectedCategory].shortLabel} Expenses`}
                      </h2>
                      {selectedCategory !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setSelectedCategory('all')}
                          className="px-2.5 py-0.5 rounded-full bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] text-[11px] font-bold text-[#44C47D] cursor-pointer"
                        >
                          Clear ×
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('expenses')}
                        className="text-xs font-bold text-[var(--ts-text-muted)] hover:text-[#44C47D] transition cursor-pointer"
                      >
                        Search & filter
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenAddExpense}
                        className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#44C47D] hover:bg-[#34B36D] text-white text-xs font-bold transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={2.5} /> Add
                      </button>
                    </div>
                  </div>

                  <ExpenseGroupList
                    expenses={filteredHomeExpenses}
                    members={tripMembers}
                    currency={activeTrip.currency}
                    onSelectExpense={(exp) => setDetailExpense(exp)}
                    onAddExpense={handleOpenAddExpense}
                  />
                </section>
              </>
            )}

            {activeTab === 'home' && !activeTrip && (
              <div className="rounded-[28px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-8 sm:p-12 text-center shadow-[var(--ts-shadow-card)] flex flex-col items-center">
                <div className="w-16 h-16 rounded-2xl hero-emerald-card flex items-center justify-center mb-4">
                  <Plus className="w-8 h-8 text-white" strokeWidth={2.5} />
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight">
                  Welcome, {state.currentUser.name || 'Traveler'}
                </h2>
                <p className="text-sm text-[var(--ts-text-muted)] mt-1.5 max-w-md">
                  You don&apos;t have any trips yet. Start a new group trip to invite friends, split
                  bills, track your budget, and settle balances transparently.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTrip(null);
                      setTripModalOpen(true);
                    }}
                    className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#2DB668] to-[#4BD387] hover:brightness-105 text-white text-sm font-bold shadow-lg shadow-emerald-500/20 cursor-pointer"
                  >
                    Create First Trip
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('trips')}
                    className="px-5 py-3 rounded-2xl bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] border border-[var(--ts-border)] text-sm font-bold cursor-pointer"
                  >
                    Join via Invite Code
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'trips' && (
              <Suspense fallback={<ViewFallback />}>
                <TripsView
                  onCreateTrip={() => {
                    setEditingTrip(null);
                    setTripModalOpen(true);
                  }}
                  onEditTrip={(trip) => {
                    setEditingTrip(trip);
                    setTripModalOpen(true);
                  }}
                  onOpenTrip={(tripId) => {
                    selectTrip(tripId);
                    setActiveTab('home');
                  }}
                />
              </Suspense>
            )}

            {activeTab === 'expenses' && (
              <Suspense fallback={<ViewFallback />}>
                <ExpensesView
                  onSelectExpense={(exp) => setDetailExpense(exp)}
                  onAddExpense={handleOpenAddExpense}
                />
              </Suspense>
            )}

            {activeTab === 'analytics' && (
              <Suspense fallback={<ViewFallback />}>
                <AnalyticsView />
              </Suspense>
            )}

            {activeTab === 'groups' && (
              <Suspense fallback={<ViewFallback />}>
                <GroupsView />
              </Suspense>
            )}

            {activeTab === 'settlements' && (
              <Suspense fallback={<ViewFallback />}>
                <SettlementsView />
              </Suspense>
            )}

            {activeTab === 'reports' && (
              <Suspense fallback={<ViewFallback />}>
                <ReportsView />
              </Suspense>
            )}

            {activeTab === 'profile' && (
              <Suspense fallback={<ViewFallback />}>
                <ProfileView />
              </Suspense>
            )}
          </div>

          {/* Desktop Right Rail: Live Balances, Quick Settlements & Recent Activity */}
          {activeTrip && (
            <aside className="hidden xl:flex flex-col gap-4 sticky top-20 h-fit no-print">
              {/* Group Balances Summary */}
              <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold">Group Balances</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('settlements')}
                    className="text-[11px] font-bold text-[#44C47D] hover:underline cursor-pointer"
                  >
                    Settle up
                  </button>
                </div>

                <div className="flex flex-col gap-2.5">
                  {balances.map((b) => {
                    const receives = b.netBalance > 0.01;
                    const owes = b.netBalance < -0.01;
                    return (
                      <div key={b.member.id} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={b.member.name} color={b.member.color} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{b.member.name}</p>
                            <p className="text-[10px] text-[var(--ts-text-muted)] tabular-nums">
                              Paid {formatMoney(b.paid, activeTrip.currency)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            'text-xs font-extrabold tabular-nums shrink-0',
                            receives && 'text-[#44C47D]',
                            owes && 'text-rose-400',
                            !receives && !owes && 'text-[var(--ts-text-muted)]'
                          )}
                        >
                          {receives
                            ? `+${formatMoney(b.netBalance, activeTrip.currency)}`
                            : owes
                              ? `-${formatMoney(Math.abs(b.netBalance), activeTrip.currency)}`
                              : 'Settled'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {debtSuggestions.length > 0 && (
                  <div className="mt-3.5 pt-3 border-t border-[var(--ts-border)]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ts-text-muted)] mb-2">
                      Suggested Transfers
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {debtSuggestions.slice(0, 3).map((d, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setActiveTab('settlements')}
                          className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] text-[11px] font-semibold transition cursor-pointer"
                        >
                          <span className="flex items-center gap-1 truncate">
                            <span className="text-rose-400 font-bold">{d.fromMember.name}</span>
                            <ArrowRight className="w-3 h-3 text-[var(--ts-text-muted)] shrink-0" />
                            <span className="text-[#44C47D] font-bold">{d.toMember.name}</span>
                          </span>
                          <span className="font-extrabold tabular-nums shrink-0 ml-1">
                            {formatMoney(d.amount, activeTrip.currency)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Trip Activity */}
              <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#44C47D]" /> Recent Activity
                  </h3>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(true)}
                    className="text-[11px] font-bold text-[var(--ts-text-muted)] hover:text-[#44C47D] cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                <div className="flex flex-col gap-2.5">
                  {tripActivities.slice(0, 4).map((act) => (
                    <div key={act.id} className="text-xs border-l-2 border-[#44C47D]/45 pl-2.5">
                      <p className="font-medium text-[var(--ts-text-secondary)] leading-snug">
                        {act.summary}
                      </p>
                      <p className="text-[10px] text-[var(--ts-text-muted)] mt-0.5">
                        {formatRelativeTime(act.createdAt)}
                      </p>
                    </div>
                  ))}
                  {tripActivities.length === 0 && (
                    <p className="text-xs text-[var(--ts-text-muted)]">No activity yet.</p>
                  )}
                </div>
              </div>
            </aside>
          )}
        </main>
      </div>

      {/* Signature Notched Mobile Bottom Navigation Dock */}
      <BottomDock
        activeTab={activeTab}
        onSelect={setActiveTab}
        onQuickAdd={handleOpenAddExpense}
        pendingDebtsCount={debtSuggestions.length}
      />

      {/* Mobile Slide-Out Menu / Trip Switcher Drawer */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm no-print"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-[290px] max-w-[85vw] h-[100dvh] bg-[var(--ts-dock)] border-r border-[var(--ts-border-strong)] px-5 flex flex-col gap-5 overflow-y-auto"
            style={{
              paddingTop: 'calc(1.25rem + env(safe-area-inset-top))',
              paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-lg font-extrabold tracking-tight text-[#44C47D]">
                TripSpend
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-10 h-10 rounded-full bg-[var(--ts-surface)] flex items-center justify-center cursor-pointer active:scale-95 transition"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ts-text-muted)]">
                  Switch Trip
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setEditingTrip(null);
                    setTripModalOpen(true);
                  }}
                  className="text-xs font-bold text-[#44C47D] px-2 py-1 rounded-lg hover:bg-[#44C47D]/10 cursor-pointer"
                >
                  + New Trip
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                {state.trips.length === 0 ? (
                  <p className="text-xs text-[var(--ts-text-muted)] px-1 py-2">
                    No trips yet. Tap + New Trip to get started.
                  </p>
                ) : (
                  state.trips.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        selectTrip(t.id);
                        setActiveTab('home');
                        setDrawerOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between min-h-[44px] px-3.5 py-2.5 rounded-xl text-left text-sm font-bold cursor-pointer active:scale-[0.99] transition',
                        t.id === activeTrip?.id
                          ? 'bg-[#44C47D]/18 text-[#44C47D] border border-[#44C47D]/35'
                          : 'bg-[var(--ts-surface)] text-[var(--ts-text)]'
                      )}
                    >
                      <span className="truncate">{t.name}</span>
                      <span className="text-[10px] font-bold opacity-75 ml-2">{t.currency}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-3 border-t border-[var(--ts-border)]">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('reports');
                  setDrawerOpen(false);
                }}
                className="flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface)] active:scale-[0.99] text-sm font-semibold cursor-pointer transition"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#44C47D]" /> Reports & CSV Export
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('profile');
                  setDrawerOpen(false);
                }}
                className="flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface)] active:scale-[0.99] text-sm font-semibold cursor-pointer transition"
              >
                <User className="w-4 h-4 text-sky-400" /> Profile & Account
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Modals & Drawers */}
      <ExpenseFormModal
        open={expenseModalOpen}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        editingExpense={editingExpense}
      />

      <ExpenseDetailModal
        expense={detailExpense}
        onClose={() => setDetailExpense(null)}
        onEdit={handleOpenEditExpense}
      />

      <TripFormModal
        open={tripModalOpen}
        onClose={() => {
          setTripModalOpen(false);
          setEditingTrip(null);
        }}
        editingTrip={editingTrip}
      />

      <NotificationsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <TripSpendProvider>
      <TripSpendShell />
    </TripSpendProvider>
  );
}
