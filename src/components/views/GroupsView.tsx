import { useState } from 'react';
import { Check, Copy, Link2, Shield, Trash2, UserPlus, XCircle } from 'lucide-react';
import { useTripSpend } from '../../context/TripSpendContext';
import { formatMoney } from '../../lib/currencies';
import { cn } from '../../lib/utils';
import type { MemberRole } from '../../types';
import { Avatar } from '../ui/Primitives';

export function GroupsView() {
  const {
    activeTrip,
    balances,
    tripInvitations,
    addMember,
    updateMemberRole,
    removeMember,
    createInvitation,
    revokeInvitation,
    pushToast,
  } = useTripSpend();

  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<MemberRole>('member');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (!activeTrip) return null;

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    addMember(activeTrip.id, { name: memberName, email: memberEmail, role: memberRole });
    setMemberName('');
    setMemberEmail('');
    setMemberRole('member');
  };

  const copyInvite = async (code: string) => {
    const shareUrl = `${window.location.origin}/?join=${code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedCode(code);
      pushToast(`Invite link copied (${code})`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      pushToast(`Share code: ${code}`, 'info');
    }
  };

  const handleRemove = (id: string) => {
    const res = removeMember(id);
    if (!res.ok) pushToast(res.error ?? 'Cannot remove member', 'error');
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">Group & Members</h2>
        <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
          Manage permissions, track every member&apos;s contribution vs. share, and share invite links.
        </p>
      </div>

      {/* Add Member Form */}
      <form
        onSubmit={handleAddMember}
        className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 flex flex-col gap-3 shadow-[var(--ts-shadow-card)]"
      >
        <div className="flex items-center gap-2 text-sm font-bold">
          <UserPlus className="w-4 h-4 text-[#44C47D]" /> Add Friend to {activeTrip.name}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_130px_auto] gap-2.5">
          <input
            type="text"
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            placeholder="Friend's name *"
            required
            className="px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
          />
          <input
            type="email"
            value={memberEmail}
            onChange={(e) => setMemberEmail(e.target.value)}
            placeholder="Email (optional)"
            className="px-3.5 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#44C47D]/50"
          />
          <select
            value={memberRole}
            onChange={(e) => setMemberRole(e.target.value as MemberRole)}
            className="px-3 py-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-sm font-semibold"
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#44C47D] hover:bg-[#34B36D] text-white text-sm font-bold transition cursor-pointer"
          >
            Add
          </button>
        </div>
      </form>

      {/* Member cards with contribution vs actual share & net balance */}
      <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
        <h3 className="text-sm font-bold mb-3">
          Members & Individual Spending ({balances.length})
        </h3>
        <div className="flex flex-col gap-2.5">
          {balances.map((b) => {
            const receives = b.netBalance > 0.01;
            const owes = b.netBalance < -0.01;
            return (
              <div
                key={b.member.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={b.member.name} color={b.member.color} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold truncate">{b.member.name}</span>
                      {b.member.role === 'admin' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-bold">
                          <Shield className="w-2.5 h-2.5" /> Admin
                        </span>
                      )}
                      {b.member.role === 'viewer' && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-300 text-[10px] font-bold">
                          Viewer
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--ts-text-muted)] truncate">
                      {b.member.email || 'Trip participant'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-x-4 gap-y-2.5 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--ts-border)]">
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] uppercase font-bold text-[var(--ts-text-muted)]">
                      Paid
                    </p>
                    <p className="text-sm font-bold tabular-nums">
                      {formatMoney(b.paid, activeTrip.currency)}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] uppercase font-bold text-[var(--ts-text-muted)]">
                      Share
                    </p>
                    <p className="text-sm font-bold tabular-nums">
                      {formatMoney(b.actualShare, activeTrip.currency)}
                    </p>
                  </div>
                  <div className="min-w-[100px] text-left sm:text-right">
                    <p className="text-[10px] uppercase font-bold text-[var(--ts-text-muted)]">
                      Balance
                    </p>
                    <p
                      className={cn(
                        'text-sm font-extrabold tabular-nums',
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
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={b.member.role}
                      onChange={(e) => updateMemberRole(b.member.id, e.target.value as MemberRole)}
                      aria-label={`Role for ${b.member.name}`}
                      className="px-2 py-1 rounded-lg bg-[var(--ts-surface)] border border-[var(--ts-border)] text-[11px] font-semibold"
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRemove(b.member.id)}
                      title="Remove member"
                      className="p-1.5 rounded-lg hover:bg-rose-500/20 text-[var(--ts-text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Shareable Invitation Links */}
      <div className="rounded-[24px] bg-[var(--ts-surface)] border border-[var(--ts-border)] p-4 shadow-[var(--ts-shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Link2 className="w-4 h-4 text-sky-400" /> Shareable Invite Links
          </div>
          <button
            type="button"
            onClick={() => createInvitation(activeTrip.id)}
            className="px-3.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 text-xs font-bold cursor-pointer"
          >
            + Generate Link
          </button>
        </div>

        <div className="flex flex-col gap-2">
          {tripInvitations.length === 0 ? (
            <p className="text-xs text-[var(--ts-text-muted)]">
              No invite links yet. Generate one to share with friends.
            </p>
          ) : (
            tripInvitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)]"
              >
                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 rounded-lg bg-[var(--ts-surface)] font-mono text-xs font-extrabold tracking-widest text-[#44C47D]">
                    {inv.code}
                  </span>
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase',
                      inv.status === 'pending' && 'bg-emerald-500/15 text-emerald-400',
                      inv.status === 'accepted' && 'bg-sky-500/15 text-sky-400',
                      inv.status === 'revoked' && 'bg-rose-500/15 text-rose-400'
                    )}
                  >
                    {inv.status}
                  </span>
                </div>

                {inv.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyInvite(inv.code)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-hover)] text-xs font-bold cursor-pointer"
                    >
                      {copiedCode === inv.code ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#44C47D]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy link
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => revokeInvitation(inv.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/20 text-[var(--ts-text-muted)] hover:text-rose-400 cursor-pointer"
                      title="Revoke invite"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
