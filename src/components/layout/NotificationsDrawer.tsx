import { Bell, CheckCheck, Clock, X } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { formatRelativeTime } from '../../lib/utils';

export function NotificationsDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    state,
    tripActivities,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useTripSpend();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm no-print" onClick={onClose}>
      <aside
        className="w-full max-w-md h-full bg-[var(--ts-surface)] border-l border-[var(--ts-border-strong)] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--ts-border)]">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#44C47D]" />
            <h2 className="text-base font-extrabold">Activity & Alerts</h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#44C47D] hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Read all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[var(--ts-surface-2)] flex items-center justify-center cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto thin-scroll p-4 flex flex-col gap-5">
          {/* Notifications */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)] mb-2.5">
              Notifications
            </h3>
            <div className="flex flex-col gap-2">
              {state.notifications.length === 0 ? (
                <p className="text-xs text-[var(--ts-text-muted)]">No notifications yet.</p>
              ) : (
                state.notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => markNotificationRead(n.id)}
                    className={`text-left p-3 rounded-2xl border transition cursor-pointer ${
                      n.isRead
                        ? 'bg-[var(--ts-surface-2)]/60 border-[var(--ts-border)] opacity-75'
                        : 'bg-[#44C47D]/10 border-[#44C47D]/35'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold">{n.title}</p>
                      <span className="text-[10px] text-[var(--ts-text-muted)] shrink-0">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ts-text-secondary)] mt-0.5">{n.body}</p>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Activity Timeline */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ts-text-muted)] mb-2.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Trip Activity Timeline
            </h3>
            <div className="relative pl-4 border-l border-[var(--ts-border-strong)] flex flex-col gap-3">
              {tripActivities.length === 0 ? (
                <p className="text-xs text-[var(--ts-text-muted)]">No activity recorded yet.</p>
              ) : (
                tripActivities.map((act) => (
                  <div key={act.id} className="relative">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#44C47D] ring-4 ring-[var(--ts-surface)] absolute -left-[21px] top-1" />
                    <p className="text-xs font-semibold text-[var(--ts-text)]">{act.summary}</p>
                    <p className="text-[10px] text-[var(--ts-text-muted)] mt-0.5">
                      {act.actorName} · {formatRelativeTime(act.createdAt)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
