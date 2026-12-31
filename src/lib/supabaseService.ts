import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { MEMBER_AVATAR_COLORS, round2 } from './utils';
import type {
  ActivityLog,
  CurrencyCode,
  Expense,
  ExpenseParticipant,
  ExpensePayer,
  Invitation,
  MemberRole,
  NotificationItem,
  Settlement,
  Trip,
  TripMember,
  UserProfile,
} from '../types';

export interface CloudWorkspaceData {
  profile: UserProfile;
  trips: Trip[];
  members: TripMember[];
  expenses: Expense[];
  settlements: Settlement[];
  invitations: Invitation[];
  notifications: NotificationItem[];
  activities: ActivityLog[];
}

export function buildProfileFromAuthUser(authUser: User): UserProfile {
  const authMeta = authUser.user_metadata ?? {};
  return {
    id: authUser.id,
    name:
      (authMeta.full_name as string) ||
      (authMeta.name as string) ||
      authUser.email?.split('@')[0] ||
      'Traveler',
    email: authUser.email || '',
    avatarUrl: (authMeta.avatar_url as string) || undefined,
    defaultCurrency: (authMeta.default_currency as CurrencyCode) || 'INR',
    authProvider: authUser.app_metadata?.provider === 'google' ? 'google' : 'email',
  };
}

/**
 * Fetches the authenticated user's complete TripSpend workspace from Supabase Postgres
 * in a SINGLE parallel round-trip (zero sequential auth waterfall).
 */
export async function fetchCloudWorkspace(
  userId: string,
  authUser?: User | null
): Promise<CloudWorkspaceData> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const [
    profileRes,
    tripsRes,
    membersRes,
    expensesRes,
    participantsRes,
    payersRes,
    settlementsRes,
    invitationsRes,
    notificationsRes,
    activitiesRes,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, email, full_name, avatar_url, default_currency')
      .eq('id', userId)
      .maybeSingle(),
    supabase.from('trips').select('*').order('created_at', { ascending: false }),
    supabase.from('trip_members').select('*').order('joined_at', { ascending: true }),
    supabase.from('expenses').select('*').order('expense_date', { ascending: false }),
    supabase.from('expense_participants').select('*'),
    supabase.from('expense_payers').select('*'),
    supabase.from('settlements').select('*').order('payment_date', { ascending: false }),
    supabase.from('invitations').select('*').order('created_at', { ascending: false }),
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(120),
  ]);

  if (profileRes.error) throw profileRes.error;
  if (tripsRes.error) throw tripsRes.error;
  if (membersRes.error) throw membersRes.error;
  if (expensesRes.error) throw expensesRes.error;
  if (participantsRes.error) throw participantsRes.error;
  if (payersRes.error) throw payersRes.error;
  if (settlementsRes.error) throw settlementsRes.error;
  if (invitationsRes.error) throw invitationsRes.error;
  if (notificationsRes.error) throw notificationsRes.error;
  if (activitiesRes.error) throw activitiesRes.error;

  const profileRow = profileRes.data;
  const fallbackProfile = authUser ? buildProfileFromAuthUser(authUser) : null;

  const profile: UserProfile = {
    id: userId,
    name: profileRow?.full_name || fallbackProfile?.name || 'Traveler',
    email: profileRow?.email || fallbackProfile?.email || '',
    avatarUrl: profileRow?.avatar_url || fallbackProfile?.avatarUrl || undefined,
    defaultCurrency:
      (profileRow?.default_currency as CurrencyCode) || fallbackProfile?.defaultCurrency || 'INR',
    authProvider: fallbackProfile?.authProvider ?? 'email',
  };

  // Backfill profile row in the background without blocking dashboard render
  if (!profileRow && profile.email) {
    void supabase.from('profiles').upsert({
      id: userId,
      email: profile.email,
      full_name: profile.name,
      avatar_url: profile.avatarUrl ?? null,
      default_currency: profile.defaultCurrency,
    });
  }

  const trips: Trip[] = (tripsRes.data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    destination: t.destination,
    description: t.description ?? '',
    startDate: t.start_date,
    endDate: t.end_date,
    budget: Number(t.budget ?? 0),
    currency: (t.currency as CurrencyCode) || 'INR',
    coverImageUrl: t.cover_image_url ?? undefined,
    status: t.status,
    createdBy: t.created_by,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  }));

  const members: TripMember[] = (membersRes.data ?? []).map((m, idx) => ({
    id: m.id,
    tripId: m.trip_id,
    userId: m.user_id ?? undefined,
    name: m.display_name,
    email: m.email ?? undefined,
    avatarUrl: m.avatar_url ?? undefined,
    color: m.avatar_color || MEMBER_AVATAR_COLORS[idx % MEMBER_AVATAR_COLORS.length],
    role: m.role as MemberRole,
    joinedAt: m.joined_at,
  }));

  const participantsByExpense = new Map<string, ExpenseParticipant[]>();
  for (const p of participantsRes.data ?? []) {
    const list = participantsByExpense.get(p.expense_id) ?? [];
    list.push({
      memberId: p.member_id,
      shareAmount: round2(Number(p.share_amount)),
      percentage: p.share_percentage !== null ? Number(p.share_percentage) : undefined,
      shares: p.share_weight !== null ? Number(p.share_weight) : undefined,
    });
    participantsByExpense.set(p.expense_id, list);
  }

  const payersByExpense = new Map<string, ExpensePayer[]>();
  for (const p of payersRes.data ?? []) {
    const list = payersByExpense.get(p.expense_id) ?? [];
    list.push({
      memberId: p.member_id,
      amountPaid: round2(Number(p.amount_paid)),
    });
    payersByExpense.set(p.expense_id, list);
  }

  const expenses: Expense[] = (expensesRes.data ?? []).map((e) => {
    const loadedPayers = payersByExpense.get(e.id);
    return {
      id: e.id,
      tripId: e.trip_id,
      title: e.title,
      description: e.description ?? '',
      amount: round2(Number(e.amount)),
      category: e.category,
      paidByMemberId: e.paid_by_member_id,
      payers:
        loadedPayers && loadedPayers.length > 0
          ? loadedPayers
          : [{ memberId: e.paid_by_member_id, amountPaid: round2(Number(e.amount)) }],
      splitMethod: e.split_method,
      participants: participantsByExpense.get(e.id) ?? [],
      expenseDate: e.expense_date,
      notes: e.notes ?? undefined,
      receiptDataUrl: e.receipt_url ?? undefined,
      createdBy: e.created_by,
      idempotencyKey: e.idempotency_key ?? undefined,
      createdAt: e.created_at,
      updatedAt: e.updated_at,
    };
  });

  const settlements: Settlement[] = (settlementsRes.data ?? []).map((s) => ({
    id: s.id,
    tripId: s.trip_id,
    fromMemberId: s.from_member_id,
    toMemberId: s.to_member_id,
    amount: round2(Number(s.amount)),
    paymentDate: s.payment_date,
    notes: s.notes ?? undefined,
    status: s.status,
    idempotencyKey: s.idempotency_key,
    createdBy: s.created_by,
    createdAt: s.created_at,
  }));

  const invitations: Invitation[] = (invitationsRes.data ?? []).map((i) => ({
    id: i.id,
    tripId: i.trip_id,
    code: i.invite_code,
    invitedEmail: i.invited_email ?? undefined,
    role: i.role,
    status: i.status,
    createdAt: i.created_at,
  }));

  const notifications: NotificationItem[] = (notificationsRes.data ?? []).map((n) => ({
    id: n.id,
    tripId: n.trip_id ?? undefined,
    title: n.title,
    body: n.body,
    isRead: Boolean(n.is_read),
    createdAt: n.created_at,
  }));

  const activities: ActivityLog[] = (activitiesRes.data ?? []).map((a) => ({
    id: a.id,
    tripId: a.trip_id,
    actorName: a.actor_name,
    actionType: a.action_type,
    summary: a.summary,
    createdAt: a.created_at,
  }));

  return {
    profile,
    trips,
    members,
    expenses,
    settlements,
    invitations,
    notifications,
    activities,
  };
}

/**
 * Uploads a data URL image (receipt or trip cover) to Supabase Storage when configured.
 */
export async function uploadDataUrlToStorage(
  bucket: 'receipts' | 'trip-covers',
  tripId: string,
  dataUrl: string,
  filenameHint = 'image.jpg'
): Promise<string> {
  if (!supabase || !dataUrl.startsWith('data:')) return dataUrl;

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const safeName = filenameHint.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${tripId}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'image/jpeg',
  });
  if (error) throw error;

  if (bucket === 'trip-covers') {
    const { data } = supabase.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  }

  // Signed URL for private receipts bucket (valid 1 year)
  const { data: signed, error: signErr } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  if (signErr) throw signErr;
  return signed.signedUrl;
}
