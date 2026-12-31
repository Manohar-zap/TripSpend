import { useState } from 'react';
import { Archive, Calendar, CheckCircle2, MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { formatMoney } from '../../lib/currencies';
import { cn, formatShortDate } from '../../lib/utils';
import type { Trip, TripStatus } from '../../types';
import { ConfirmDialog, EmptyState } from '../ui/Primitives';

interface TripsViewProps {
  onCreateTrip: () => void;
  onEditTrip: (trip: Trip) => void;
  onOpenTrip: (tripId: string) => void;
}

export function TripsView({ onCreateTrip, onEditTrip, onOpenTrip }: TripsViewProps) {
  const { state, deleteTrip, updateTrip, joinTripByCode, pushToast } = useTripSpend();
  const [filter, setFilter] = useState<'all' | TripStatus>('all');
  const [joinCode, setJoinCode] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Trip | null>(null);

  const visibleTrips = state.trips.filter((t) => filter === 'all' || t.status === filter);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    const res = await joinTripByCode(joinCode);
    if (res.ok) {
      pushToast(res.tripName ? `Joined trip "${res.tripName}"!` : 'Joined trip successfully!');
      setJoinCode('');
      if (res.tripId) onOpenTrip(res.tripId);
    } else {
      pushToast(res.error ?? 'Could not join trip', 'error');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Your Trips</h2>
          <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
            Switch between active adventures, archive completed journeys, or join via invite code.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateTrip}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#2DB668] to-[#4BD387] text-white text-sm font-bold shadow-lg shadow-emerald-500/20 hover:brightness-105 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={2.5} /> New Trip
        </button>
      </div>

      {/* Filter pills + quick join code */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex gap-1.5 bg-[var(--ts-surface)] border border-[var(--ts-border)] p-1 rounded-2xl w-fit">
          {(['all', 'active', 'completed', 'archived'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition cursor-pointer',
                filter === status
                  ? 'bg-[#44C47D] text-white shadow-sm'
                  : 'text-[var(--ts-text-muted)] hover:text-[var(--ts-text)]'
              )}
            >
              {status}
            </button>
          ))}
        </div>

        <form onSubmit={handleJoin} className="flex items-center gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Enter invite code"
            className="px-3.5 py-2 rounded-xl bg-[var(--ts-surface)] border border-[var(--ts-border)] text-xs font-bold tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50 w-44"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface-hover)] border border-[var(--ts-border)] text-xs font-bold cursor-pointer"
          >
            Join
          </button>
        </form>
      </div>

      {visibleTrips.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-6 h-6" />}
          title="No trips found"
          description="Create a new group trip or try switching the status filter above."
          action={
            <button
              type="button"
              onClick={onCreateTrip}
              className="px-4 py-2 rounded-xl bg-[#44C47D] text-white text-sm font-bold cursor-pointer"
            >
              Create Trip
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleTrips.map((trip) => {
            const members = state.members.filter((m) => m.tripId === trip.id);
            const expenses = state.expenses.filter((e) => e.tripId === trip.id);
            const spent = expenses.reduce((sum, e) => sum + e.amount, 0);
            const pct = trip.budget > 0 ? Math.min(100, Math.round((spent / trip.budget) * 100)) : 0;
            const isActive = trip.id === state.activeTripId;

            return (
              <div
                key={trip.id}
                className={cn(
                  'rounded-[24px] overflow-hidden bg-[var(--ts-surface)] border transition shadow-[var(--ts-shadow-card)] flex flex-col',
                  isActive ? 'border-[#44C47D] ring-1 ring-[#44C47D]/40' : 'border-[var(--ts-border)]'
                )}
              >
                <button
                  type="button"
                  onClick={() => onOpenTrip(trip.id)}
                  className="relative h-36 w-full text-left overflow-hidden cursor-pointer group"
                >
                  {trip.coverImageUrl ? (
                    <img
                      src={trip.coverImageUrl}
                      alt={trip.destination}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full hero-emerald-card" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span
                      className={cn(
                        'px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider',
                        trip.status === 'active' && 'bg-emerald-500 text-white',
                        trip.status === 'completed' && 'bg-sky-500 text-white',
                        trip.status === 'archived' && 'bg-slate-600 text-white'
                      )}
                    >
                      {trip.status}
                    </span>
                    {isActive && (
                      <span className="px-2 py-0.5 rounded-full bg-white/95 text-slate-900 text-[10px] font-extrabold">
                        Current
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <h3 className="text-xl font-extrabold leading-tight truncate">{trip.name}</h3>
                    {trip.destination && trip.destination !== trip.name && (
                      <p className="text-xs text-white/85 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 shrink-0" /> {trip.destination}
                      </p>
                    )}
                  </div>
                </button>

                <div className="p-4 flex flex-col gap-3 flex-1">
                  <div className="flex items-center justify-between text-xs text-[var(--ts-text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {trip.startDate === trip.endDate
                        ? formatShortDate(trip.startDate)
                        : `${formatShortDate(trip.startDate)} – ${formatShortDate(trip.endDate)}`}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Users className="w-3.5 h-3.5" /> {members.length} members
                    </span>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between mb-1">
                      <span className="text-lg font-extrabold tabular-nums">
                        {formatMoney(spent, trip.currency)}
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--ts-text-muted)] tabular-nums">
                        of {formatMoney(trip.budget, trip.currency)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--ts-surface-2)] overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          spent > trip.budget && trip.budget > 0 ? 'bg-rose-500' : 'bg-[#44C47D]'
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--ts-border)] mt-auto">
                    <button
                      type="button"
                      onClick={() => onOpenTrip(trip.id)}
                      className="text-xs font-bold text-[#44C47D] hover:underline cursor-pointer"
                    >
                      Open Dashboard →
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateTrip(trip.id, {
                            status: trip.status === 'completed' ? 'active' : 'completed',
                          })
                        }
                        title={trip.status === 'completed' ? 'Mark Active' : 'Mark Completed'}
                        className="p-1.5 rounded-lg hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-muted)] hover:text-sky-400 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTrip(trip.id, { status: 'archived' })}
                        title="Archive Trip"
                        className="p-1.5 rounded-lg hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-muted)] hover:text-amber-400 cursor-pointer"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditTrip(trip)}
                        title="Edit Trip"
                        className="p-1.5 rounded-lg hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-muted)] hover:text-[var(--ts-text)] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(trip)}
                        title="Delete Trip"
                        className="p-1.5 rounded-lg hover:bg-rose-500/15 text-[var(--ts-text-muted)] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Trip?"
        message={`Deleting "${deleteTarget?.name ?? ''}" removes all its expenses, members, and settlements. This action cannot be undone.`}
        confirmLabel="Delete Trip"
        onConfirm={() => {
          if (deleteTarget) deleteTrip(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
