import { useEffect, useState } from 'react';
import { Cloud, LogOut, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { CURRENCIES, formatMoney } from '../../lib/currencies';
import type { CurrencyCode } from '../../types';
import { Avatar, ConfirmDialog } from '../ui/Primitives';

export function ProfileView() {
  const {
    state,
    isSupabaseReady,
    updateProfile,
    toggleTheme,
    signInWithGoogle,
    signOut,
    clearWorkspaceData,
  } = useTripSpend();

  const [name, setName] = useState(state.currentUser.name);
  const [email, setEmail] = useState(state.currentUser.email);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(
    state.currentUser.defaultCurrency
  );
  const [clearOpen, setClearOpen] = useState(false);

  useEffect(() => {
    setName(state.currentUser.name);
    setEmail(state.currentUser.email);
    setDefaultCurrency(state.currentUser.defaultCurrency);
  }, [state.currentUser.name, state.currentUser.email, state.currentUser.defaultCurrency]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ name: name.trim(), email: email.trim(), defaultCurrency });
  };

  const completedTrips = state.trips.filter((t) => t.status === 'completed');

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">Profile & Account</h2>
        <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
          Manage your identity, currency preferences, theme, and Supabase cloud connection.
        </p>
      </div>

      {/* Profile Header Card */}
      <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-5 shadow-[var(--ts-shadow-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={state.currentUser.name} size="xl" color="#44C47D" />
          <div>
            <h3 className="text-xl font-extrabold">{state.currentUser.name}</h3>
            <p className="text-sm text-[var(--ts-text-muted)]">{state.currentUser.email}</p>
            <span className="inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-0.5 rounded-full bg-[#44C47D]/15 text-[#44C47D] text-[10px] font-bold uppercase">
              <ShieldCheck className="w-3 h-3" />
              {state.currentUser.authProvider} account
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] text-xs font-bold cursor-pointer"
          >
            {state.theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" /> Light Mode
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-sky-400" /> Dark Mode
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-xs font-bold cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </div>

      {/* Edit Profile Details */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-5 shadow-[var(--ts-shadow-card)] flex flex-col gap-3.5"
      >
        <h3 className="text-sm font-bold">Edit Profile Details</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSupabaseReady}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium disabled:opacity-60"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ts-text-secondary)] block mb-1">
              Default Currency
            </label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#44C47D] hover:bg-[#34B36D] text-white text-xs font-bold cursor-pointer"
          >
            Save Profile
          </button>
        </div>
      </form>

      {/* Supabase Cloud Status */}
      <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-5 shadow-[var(--ts-shadow-card)] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-bold">Cloud Sync Status (Supabase)</h3>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
              isSupabaseReady
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'bg-amber-500/20 text-amber-400'
            }`}
          >
            {isSupabaseReady ? 'Connected · Realtime Live' : 'Not Linked Yet'}
          </span>
        </div>
        <p className="text-xs text-[var(--ts-text-muted)] leading-relaxed">
          {isSupabaseReady
            ? 'All trips, expenses, receipts, and settlements synchronize live across group members with PostgreSQL Row Level Security.'
            : 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your Vercel project Environment Variables (and run supabase/migrations/0001_tripspend_schema.sql) to turn on cloud sync, file storage, and Google OAuth.'}
        </p>
        {isSupabaseReady && state.currentUser.authProvider !== 'google' && (
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="self-start px-4 py-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold cursor-pointer"
          >
            Link Google Account
          </button>
        )}
      </div>

      {/* Personal Trip History */}
      <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-5 shadow-[var(--ts-shadow-card)]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold">
            Personal Trip History ({state.trips.length} total · {completedTrips.length} completed)
          </h3>
          {!isSupabaseReady && state.trips.length > 0 && (
            <button
              type="button"
              onClick={() => setClearOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400 hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Local Data
            </button>
          )}
        </div>
        {state.trips.length === 0 ? (
          <p className="text-xs text-[var(--ts-text-muted)]">
            No trips yet. Create your first trip from the Trips tab or home screen.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {state.trips.map((t) => {
              const spent = state.expenses
                .filter((e) => e.tripId === t.id)
                .reduce((s, e) => s + e.amount, 0);
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-xs"
                >
                  <div>
                    <p className="font-bold text-sm">{t.name}</p>
                    <p className="text-[var(--ts-text-muted)]">
                      {t.destination} · <span className="capitalize">{t.status}</span>
                    </p>
                  </div>
                  <span className="font-extrabold tabular-nums text-[#44C47D]">
                    {formatMoney(spent, t.currency)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={clearOpen}
        title="Clear Local Workspace?"
        message="This permanently removes all locally stored trips, expenses, and settlements on this device."
        confirmLabel="Clear Data"
        onConfirm={clearWorkspaceData}
        onCancel={() => setClearOpen(false)}
      />
    </div>
  );
}
