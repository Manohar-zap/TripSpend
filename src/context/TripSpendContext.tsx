import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { formatMoney } from '../lib/currencies';
import {
  calculateMemberBalances,
  calculateSimplifiedDebts,
  getExpensePayers,
} from '../lib/finance';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  buildProfileFromAuthUser,
  fetchCloudWorkspace,
  uploadDataUrlToStorage,
} from '../lib/supabaseService';
import { makeId, MEMBER_AVATAR_COLORS, round2 } from '../lib/utils';
import type {
  ActivityLog,
  AppState,
  CurrencyCode,
  DebtSuggestion,
  Expense,
  Invitation,
  MemberBalance,
  MemberRole,
  Settlement,
  ThemeMode,
  Trip,
  TripMember,
  TripStatus,
  UserProfile,
} from '../types';

const STORAGE_KEY = 'tripspend_prod_v1';
const LEGACY_DEMO_KEY = 'tripspend_state_v1';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface TripInput {
  name: string;
  destination: string;
  description: string;
  startDate: string;
  endDate: string;
  budget: number;
  currency: CurrencyCode;
  coverImageUrl?: string;
  status?: TripStatus;
}

interface ExpenseInput {
  title: string;
  description: string;
  amount: number;
  category: Expense['category'];
  paidByMemberId: string;
  payers?: Expense['payers'];
  splitMethod: Expense['splitMethod'];
  participants: Expense['participants'];
  expenseDate: string;
  notes?: string;
  receiptDataUrl?: string;
  receiptName?: string;
  idempotencyKey?: string;
}

interface SettlementInput {
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  paymentDate: string;
  notes?: string;
  status?: Settlement['status'];
  idempotencyKey?: string;
}

interface TripSpendContextValue {
  state: AppState;
  activeTrip: Trip | undefined;
  tripMembers: TripMember[];
  tripExpenses: Expense[];
  tripSettlements: Settlement[];
  tripInvitations: Invitation[];
  tripActivities: ActivityLog[];
  balances: MemberBalance[];
  debtSuggestions: DebtSuggestion[];
  totalSpent: number;
  remainingBudget: number;
  budgetUtilization: number;
  unreadCount: number;
  isSupabaseReady: boolean;
  isCloudLoading: boolean;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  pushToast: (message: string, type?: ToastItem['type']) => void;

  // Theme & auth
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  updateProfile: (patch: Partial<Pick<UserProfile, 'name' | 'email' | 'defaultCurrency' | 'avatarUrl'>>) => void;
  startLocalAccount: (data: { name: string; email: string; defaultCurrency: CurrencyCode }) => void;
  signInWithSupabase: (email: string, password: string) => Promise<void>;
  signUpWithSupabase: (
    name: string,
    email: string,
    password: string,
    defaultCurrency?: CurrencyCode
  ) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;

  // Trips
  selectTrip: (tripId: string) => void;
  createTrip: (input: TripInput) => Trip;
  updateTrip: (tripId: string, patch: Partial<TripInput>) => void;
  deleteTrip: (tripId: string) => void;
  setTripCurrency: (tripId: string, currency: CurrencyCode) => void;

  // Members & Invitations
  addMember: (tripId: string, data: { name: string; email?: string; role?: MemberRole }) => void;
  updateMemberRole: (memberId: string, role: MemberRole) => void;
  removeMember: (memberId: string) => Promise<{ ok: boolean; error?: string; blockers?: string[] }>;
  createInvitation: (tripId: string, email?: string, role?: MemberRole) => Invitation;
  revokeInvitation: (inviteId: string) => void;
  joinTripByCode: (
    code: string,
    memberName?: string
  ) => Promise<{ ok: boolean; error?: string; tripName?: string; tripId?: string }>;

  // Expenses
  addExpense: (input: ExpenseInput) => { ok: boolean; error?: string; expense?: Expense };
  updateExpense: (expenseId: string, input: ExpenseInput) => { ok: boolean; error?: string };
  deleteExpense: (expenseId: string) => void;

  // Settlements
  recordSettlement: (input: SettlementInput) => { ok: boolean; error?: string };
  markSettlementCompleted: (settlementId: string) => void;
  deleteSettlement: (settlementId: string) => void;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearWorkspaceData: () => void;
}

const TripSpendContext = createContext<TripSpendContextValue | null>(null);

function createEmptyState(): AppState {
  return {
    currentUser: {
      id: '',
      name: '',
      email: '',
      defaultCurrency: 'INR',
      authProvider: 'local',
    },
    isAuthenticated: false,
    theme: 'dark',
    activeTripId: '',
    trips: [],
    members: [],
    expenses: [],
    settlements: [],
    invitations: [],
    notifications: [],
    activities: [],
  };
}

function loadInitialState(): AppState {
  try {
    // Purge legacy demo data if present in browser storage
    localStorage.removeItem(LEGACY_DEMO_KEY);
    if (isSupabaseConfigured) {
      // Wait for real Supabase Auth session
      const themeRaw = localStorage.getItem('tripspend_theme') as ThemeMode | null;
      return { ...createEmptyState(), theme: themeRaw === 'light' ? 'light' : 'dark' };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.trips) && parsed.currentUser) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createEmptyState();
}

export function TripSpendProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isCloudLoading, setIsCloudLoading] = useState<boolean>(isSupabaseConfigured);
  const recentKeysRef = useRef<Set<string>>(new Set());
  const inFlightSyncRef = useRef<Promise<void> | null>(null);
  const lastSyncedUserRef = useRef<string | null>(null);

  // Persist local mode state (no demo data)
  useEffect(() => {
    try {
      localStorage.setItem('tripspend_theme', state.theme);
      if (!isSupabaseConfigured) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      // ignore quota errors
    }
  }, [state]);

  // Sync dark/light class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#18222C');
    } else {
      root.classList.remove('dark');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F2F5F9');
    }
  }, [state.theme]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, type === 'error' ? 5200 : 3400);
  }, []);

  const syncFromCloud = useCallback(
    async (userId: string, authUser?: User | null) => {
      if (!supabase) return;
      if (inFlightSyncRef.current) return inFlightSyncRef.current;

      const task = (async () => {
        try {
          const data = await fetchCloudWorkspace(userId, authUser);
          lastSyncedUserRef.current = userId;
          setState((prev) => ({
            ...prev,
            isAuthenticated: true,
            currentUser: data.profile,
            trips: data.trips,
            activeTripId:
              data.trips.some((t) => t.id === prev.activeTripId)
                ? prev.activeTripId
                : data.trips[0]?.id ?? '',
            members: data.members,
            expenses: data.expenses,
            settlements: data.settlements,
            invitations: data.invitations,
            notifications: data.notifications,
            activities: data.activities,
          }));
        } catch (err) {
          pushToast(
            err instanceof Error ? `Sync error: ${err.message}` : 'Failed to sync with Supabase',
            'error'
          );
        } finally {
          inFlightSyncRef.current = null;
          setIsCloudLoading(false);
        }
      })();

      inFlightSyncRef.current = task;
      return task;
    },
    [pushToast]
  );

  // Supabase Auth lifecycle (single deduplicated path, instant UI reveal on OAuth return)
  useEffect(() => {
    if (!supabase) {
      setIsCloudLoading(false);
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user;
      if (!user) {
        lastSyncedUserRef.current = null;
        setState((prev) => ({ ...createEmptyState(), theme: prev.theme }));
        setIsCloudLoading(false);
        return;
      }

      // Reveal dashboard immediately with session profile metadata while data loads in parallel
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        currentUser:
          prev.currentUser.id === user.id ? prev.currentUser : buildProfileFromAuthUser(user),
      }));
      setIsCloudLoading(false);

      // Skip redundant full workspace re-fetch on silent background token refreshes
      if (event === 'TOKEN_REFRESHED' && lastSyncedUserRef.current === user.id) return;
      void syncFromCloud(user.id, user);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [syncFromCloud]);

  // Live Realtime updates when authenticated with Supabase
  useEffect(() => {
    if (!supabase || !state.isAuthenticated || !state.currentUser.id) return;
    const uid = state.currentUser.id;

    const channel = supabase
      .channel(`tripspend_sync_${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, () => {
        void syncFromCloud(uid);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members' }, () => {
        void syncFromCloud(uid);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, () => {
        void syncFromCloud(uid);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_payers' }, () => {
        void syncFromCloud(uid);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements' }, () => {
        void syncFromCloud(uid);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        void syncFromCloud(uid);
      })
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [state.isAuthenticated, state.currentUser.id, syncFromCloud]);

  const activeTrip = useMemo(
    () => state.trips.find((t) => t.id === state.activeTripId) ?? state.trips[0],
    [state.trips, state.activeTripId]
  );

  const tripMembers = useMemo(
    () => (activeTrip ? state.members.filter((m) => m.tripId === activeTrip.id) : []),
    [state.members, activeTrip]
  );

  const tripExpenses = useMemo(
    () =>
      activeTrip
        ? state.expenses
            .filter((e) => e.tripId === activeTrip.id)
            .sort((a, b) => {
              const dateCmp = b.expenseDate.localeCompare(a.expenseDate);
              return dateCmp !== 0 ? dateCmp : b.createdAt.localeCompare(a.createdAt);
            })
        : [],
    [state.expenses, activeTrip]
  );

  const tripSettlements = useMemo(
    () =>
      activeTrip
        ? state.settlements
            .filter((s) => s.tripId === activeTrip.id)
            .sort(
              (a, b) =>
                b.paymentDate.localeCompare(a.paymentDate) ||
                b.createdAt.localeCompare(a.createdAt)
            )
        : [],
    [state.settlements, activeTrip]
  );

  const tripInvitations = useMemo(
    () => (activeTrip ? state.invitations.filter((i) => i.tripId === activeTrip.id) : []),
    [state.invitations, activeTrip]
  );

  const tripActivities = useMemo(
    () =>
      activeTrip
        ? state.activities
            .filter((a) => a.tripId === activeTrip.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
    [state.activities, activeTrip]
  );

  const balances = useMemo(
    () => calculateMemberBalances(tripMembers, tripExpenses, tripSettlements),
    [tripMembers, tripExpenses, tripSettlements]
  );

  const debtSuggestions = useMemo(() => calculateSimplifiedDebts(balances), [balances]);

  const totalSpent = useMemo(
    () => round2(tripExpenses.reduce((sum, e) => sum + e.amount, 0)),
    [tripExpenses]
  );

  const remainingBudget = useMemo(
    () => round2((activeTrip?.budget ?? 0) - totalSpent),
    [activeTrip, totalSpent]
  );

  const budgetUtilization = useMemo(() => {
    if (!activeTrip || activeTrip.budget <= 0) return 0;
    return Math.round((totalSpent / activeTrip.budget) * 100);
  }, [activeTrip, totalSpent]);

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.isRead).length,
    [state.notifications]
  );

  const setTheme = useCallback((theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const startLocalAccount = useCallback(
    (data: { name: string; email: string; defaultCurrency: CurrencyCode }) => {
      const uid = state.currentUser.id || makeId('usr');
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        currentUser: {
          id: uid,
          name: data.name.trim(),
          email: data.email.trim(),
          defaultCurrency: data.defaultCurrency,
          authProvider: 'local',
        },
      }));
      pushToast(`Welcome to TripSpend, ${data.name.trim()}!`);
    },
    [pushToast, state.currentUser.id]
  );

  const updateProfile = useCallback(
    (patch: Partial<Pick<UserProfile, 'name' | 'email' | 'defaultCurrency' | 'avatarUrl'>>) => {
      setState((prev) => {
        const updatedUser = { ...prev.currentUser, ...patch };
        const updatedMembers = prev.members.map((m) =>
          m.userId === prev.currentUser.id && patch.name ? { ...m, name: patch.name } : m
        );
        return { ...prev, currentUser: updatedUser, members: updatedMembers };
      });
      if (supabase && state.currentUser.id) {
        void supabase
          .from('profiles')
          .update({
            full_name: patch.name,
            default_currency: patch.defaultCurrency,
            avatar_url: patch.avatarUrl,
          })
          .eq('id', state.currentUser.id)
          .then(({ error }) => {
            if (error) pushToast(error.message, 'error');
          });
      }
      pushToast('Profile updated');
    },
    [pushToast, state.currentUser.id]
  );

  const signInWithSupabase = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error('Supabase is not configured yet.');
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      pushToast('Signed in successfully');
    },
    [pushToast]
  );

  const signUpWithSupabase = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      defaultCurrency: CurrencyCode = 'INR'
    ) => {
      if (!supabase) throw new Error('Supabase is not configured yet.');
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, default_currency: defaultCurrency } },
      });
      if (error) throw error;
      // Only upsert directly when a session exists; otherwise the handle_new_user DB trigger creates the profile.
      if (data.user && data.session) {
        const { error: pErr } = await supabase.from('profiles').upsert({
          id: data.user.id,
          email,
          full_name: name,
          default_currency: defaultCurrency,
        });
        if (pErr) throw pErr;
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    if (!supabase) throw new Error('Supabase is not configured yet.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) throw error;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      pushToast('Connect Supabase env vars to enable Google OAuth.', 'info');
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) pushToast(error.message, 'error');
  }, [pushToast]);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setState((prev) => ({ ...prev, isAuthenticated: false }));
    pushToast('Signed out safely', 'info');
  }, [pushToast]);

  const selectTrip = useCallback((tripId: string) => {
    setState((prev) => ({ ...prev, activeTripId: tripId }));
  }, []);

  const createTrip = useCallback(
    (input: TripInput): Trip => {
      const now = new Date().toISOString();
      const tripId = isSupabaseConfigured ? crypto.randomUUID() : makeId('trip');
      const creatorMemberId = isSupabaseConfigured ? crypto.randomUUID() : makeId('mem');
      const inviteId = isSupabaseConfigured ? crypto.randomUUID() : makeId('inv');
      const inviteCode = `${
        input.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5).toUpperCase() || 'TRIP'
      }${Math.floor(100 + Math.random() * 899)}`;

      const trip: Trip = {
        id: tripId,
        name: input.name.trim(),
        destination: input.destination.trim(),
        description: input.description.trim(),
        startDate: input.startDate,
        endDate: input.endDate,
        budget: Math.max(0, round2(input.budget)),
        currency: input.currency,
        coverImageUrl: input.coverImageUrl,
        status: input.status ?? 'active',
        createdBy: state.currentUser.id,
        createdAt: now,
        updatedAt: now,
      };
      const creatorMember: TripMember = {
        id: creatorMemberId,
        tripId,
        userId: state.currentUser.id,
        name: state.currentUser.name,
        email: state.currentUser.email,
        color: MEMBER_AVATAR_COLORS[0],
        role: 'admin',
        joinedAt: now,
      };
      const invite: Invitation = {
        id: inviteId,
        tripId,
        code: inviteCode,
        role: 'member',
        status: 'pending',
        createdAt: now,
      };
      const log: ActivityLog = {
        id: makeId('act'),
        tripId,
        actorName: state.currentUser.name,
        actionType: 'trip_created',
        summary: `Created trip "${trip.name}" (${trip.destination})`,
        createdAt: now,
      };

      setState((prev) => ({
        ...prev,
        trips: [trip, ...prev.trips],
        activeTripId: tripId,
        members: [...prev.members, creatorMember],
        invitations: [invite, ...prev.invitations],
        activities: [log, ...prev.activities],
      }));

      if (supabase && state.currentUser.id) {
        void (async () => {
          try {
            let finalCover = input.coverImageUrl;
            if (finalCover?.startsWith('data:')) {
              finalCover = await uploadDataUrlToStorage('trip-covers', tripId, finalCover, 'cover.jpg');
            }
            const { error: tErr } = await supabase.from('trips').insert({
              id: tripId,
              name: trip.name,
              destination: trip.destination,
              description: trip.description,
              start_date: trip.startDate,
              end_date: trip.endDate,
              budget: trip.budget,
              currency: trip.currency,
              cover_image_url: finalCover ?? null,
              status: trip.status,
              created_by: state.currentUser.id,
            });
            if (tErr) throw tErr;
            const { error: mErr } = await supabase.from('trip_members').insert({
              id: creatorMemberId,
              trip_id: tripId,
              user_id: state.currentUser.id,
              display_name: creatorMember.name,
              email: creatorMember.email ?? null,
              avatar_color: creatorMember.color,
              role: 'admin',
            });
            if (mErr) throw mErr;
            const { error: iErr } = await supabase.from('invitations').insert({
              id: inviteId,
              trip_id: tripId,
              invite_code: inviteCode,
              role: 'member',
              status: 'pending',
              created_by: state.currentUser.id,
            });
            if (iErr) throw iErr;
            const { error: aErr } = await supabase.from('activity_logs').insert({
              trip_id: tripId,
              actor_name: state.currentUser.name,
              actor_id: state.currentUser.id,
              action_type: 'trip_created',
              summary: log.summary,
            });
            if (aErr) throw aErr;
          } catch (err) {
            pushToast(err instanceof Error ? err.message : 'Failed to save trip to cloud', 'error');
          }
        })();
      }

      pushToast(`Trip "${trip.name}" created`);
      return trip;
    },
    [pushToast, state.currentUser]
  );

  const updateTrip = useCallback(
    (tripId: string, patch: Partial<TripInput>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        trips: prev.trips.map((t) =>
          t.id === tripId
            ? {
                ...t,
                ...patch,
                budget: patch.budget !== undefined ? Math.max(0, round2(patch.budget)) : t.budget,
                updatedAt: now,
              }
            : t
        ),
        activities: [
          {
            id: makeId('act'),
            tripId,
            actorName: prev.currentUser.name,
            actionType: 'trip_updated',
            summary: `Updated trip settings`,
            createdAt: now,
          },
          ...prev.activities,
        ],
      }));

      if (supabase) {
        void (async () => {
          try {
            const payload: Record<string, unknown> = {};
            if (patch.name !== undefined) payload.name = patch.name.trim();
            if (patch.destination !== undefined) payload.destination = patch.destination.trim();
            if (patch.description !== undefined) payload.description = patch.description.trim();
            if (patch.startDate !== undefined) payload.start_date = patch.startDate;
            if (patch.endDate !== undefined) payload.end_date = patch.endDate;
            if (patch.budget !== undefined) payload.budget = Math.max(0, round2(patch.budget));
            if (patch.currency !== undefined) payload.currency = patch.currency;
            if (patch.status !== undefined) payload.status = patch.status;
            if (patch.coverImageUrl !== undefined) {
              payload.cover_image_url = patch.coverImageUrl.startsWith('data:')
                ? await uploadDataUrlToStorage('trip-covers', tripId, patch.coverImageUrl, 'cover.jpg')
                : patch.coverImageUrl;
            }
            const { error } = await supabase.from('trips').update(payload).eq('id', tripId);
            if (error) throw error;
          } catch (err) {
            pushToast(err instanceof Error ? err.message : 'Failed to update trip', 'error');
          }
        })();
      }
      pushToast('Trip updated');
    },
    [pushToast]
  );

  const setTripCurrency = useCallback(
    (tripId: string, currency: CurrencyCode) => {
      setState((prev) => ({
        ...prev,
        trips: prev.trips.map((t) => (t.id === tripId ? { ...t, currency } : t)),
      }));
      if (supabase) {
        void supabase
          .from('trips')
          .update({ currency })
          .eq('id', tripId)
          .select('id')
          .then(({ data, error }) => {
            if (error || !data || data.length === 0) {
              pushToast(error?.message || 'Only trip admins can change the currency.', 'error');
              if (state.currentUser.id) void syncFromCloud(state.currentUser.id);
            }
          });
      }
      pushToast(`Display currency switched to ${currency}`, 'info');
    },
    [pushToast, state.currentUser.id, syncFromCloud]
  );

  const deleteTrip = useCallback(
    (tripId: string) => {
      const snapshot = state;
      setState((prev) => {
        const remainingTrips = prev.trips.filter((t) => t.id !== tripId);
        return {
          ...prev,
          trips: remainingTrips,
          activeTripId:
            prev.activeTripId === tripId ? remainingTrips[0]?.id ?? '' : prev.activeTripId,
          members: prev.members.filter((m) => m.tripId !== tripId),
          expenses: prev.expenses.filter((e) => e.tripId !== tripId),
          settlements: prev.settlements.filter((s) => s.tripId !== tripId),
          invitations: prev.invitations.filter((i) => i.tripId !== tripId),
          activities: prev.activities.filter((a) => a.tripId !== tripId),
          notifications: prev.notifications.filter((n) => n.tripId !== tripId),
        };
      });
      if (supabase) {
        void supabase
          .from('trips')
          .delete()
          .eq('id', tripId)
          .select('id')
          .then(({ data, error }) => {
            if (error || !data || data.length === 0) {
              setState(snapshot);
              pushToast(error?.message || 'Only trip admins can delete this trip.', 'error');
              return;
            }
            pushToast('Trip deleted', 'info');
          });
        return;
      }
      pushToast('Trip deleted', 'info');
    },
    [pushToast, state]
  );

  const addMember = useCallback(
    (tripId: string, data: { name: string; email?: string; role?: MemberRole }) => {
      const cleanName = data.name.trim();
      if (!cleanName) return;
      const now = new Date().toISOString();
      const memberId = isSupabaseConfigured ? crypto.randomUUID() : makeId('mem');
      const existingCount = state.members.filter((m) => m.tripId === tripId).length;
      const color = MEMBER_AVATAR_COLORS[existingCount % MEMBER_AVATAR_COLORS.length];
      const member: TripMember = {
        id: memberId,
        tripId,
        name: cleanName,
        email: data.email?.trim() || undefined,
        color,
        role: data.role ?? 'member',
        joinedAt: now,
      };
      const tripName = state.trips.find((t) => t.id === tripId)?.name ?? 'trip';

      setState((prev) => ({
        ...prev,
        members: [...prev.members, member],
        activities: [
          {
            id: makeId('act'),
            tripId,
            actorName: cleanName,
            actionType: 'member_joined',
            summary: `${cleanName} joined ${tripName}`,
            createdAt: now,
          },
          ...prev.activities,
        ],
        notifications: [
          {
            id: makeId('notif'),
            tripId,
            title: `New member in ${tripName}`,
            body: `${cleanName} was added to the group.`,
            isRead: false,
            createdAt: now,
          },
          ...prev.notifications,
        ],
      }));

      if (supabase) {
        void supabase
          .from('trip_members')
          .insert({
            id: memberId,
            trip_id: tripId,
            display_name: cleanName,
            email: data.email?.trim() || null,
            avatar_color: color,
            role: member.role,
          })
          .then(({ error }) => {
            if (error) pushToast(error.message, 'error');
          });
      }
      pushToast(`${cleanName} added to trip`);
    },
    [pushToast, state.members, state.trips]
  );

  const updateMemberRole = useCallback(
    (memberId: string, role: MemberRole) => {
      const prevRole = state.members.find((m) => m.id === memberId)?.role;
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, role } : m)),
      }));
      if (supabase) {
        void supabase
          .from('trip_members')
          .update({ role })
          .eq('id', memberId)
          .select('id')
          .then(({ data, error }) => {
            if (error || !data || data.length === 0) {
              if (prevRole) {
                setState((prev) => ({
                  ...prev,
                  members: prev.members.map((m) =>
                    m.id === memberId ? { ...m, role: prevRole } : m
                  ),
                }));
              }
              pushToast(error?.message || 'Only trip admins can change member roles.', 'error');
              return;
            }
            pushToast(`Member role updated to ${role}`);
          });
        return;
      }
      pushToast(`Member role updated to ${role}`);
    },
    [pushToast, state.members]
  );

  const removeMember = useCallback(
    async (
      memberId: string
    ): Promise<{ ok: boolean; error?: string; blockers?: string[] }> => {
      const member = state.members.find((m) => m.id === memberId);
      if (!member) {
        return { ok: false, error: 'Member not found.' };
      }

      const tripObj = state.trips.find((t) => t.id === member.tripId);
      const sameTripMembers = state.members.filter((m) => m.tripId === member.tripId);
      if (sameTripMembers.length <= 1) {
        return {
          ok: false,
          error: 'A trip must have at least one member. Delete the trip instead if you no longer need it.',
        };
      }

      // Check admin permissions upfront on client (RLS also enforces on server)
      const meInTrip = sameTripMembers.find((m) => m.userId === state.currentUser.id);
      const amAdmin =
        !isSupabaseConfigured ||
        meInTrip?.role === 'admin' ||
        tripObj?.createdBy === state.currentUser.id;
      if (!amAdmin) {
        return {
          ok: false,
          error: 'Only a trip admin can remove members from this trip.',
        };
      }

      // Check linked expenses (any co-payer OR participant)
      const linkedExpenses = state.expenses.filter(
        (e) =>
          e.tripId === member.tripId &&
          (getExpensePayers(e).some((p) => p.memberId === memberId) ||
            e.participants.some((p) => p.memberId === memberId))
      );
      // Check linked settlements
      const linkedSettlements = state.settlements.filter(
        (s) =>
          s.tripId === member.tripId &&
          (s.fromMemberId === memberId || s.toMemberId === memberId)
      );

      if (linkedExpenses.length > 0 || linkedSettlements.length > 0) {
        const blockers: string[] = [];
        for (const e of linkedExpenses.slice(0, 6)) {
          const isPayer = getExpensePayers(e).some((p) => p.memberId === memberId);
          blockers.push(
            `Expense: "${e.title}" (${isPayer ? 'payer' : 'participant'})`
          );
        }
        if (linkedExpenses.length > 6) {
          blockers.push(`...and ${linkedExpenses.length - 6} more expense(s)`);
        }
        if (linkedSettlements.length > 0) {
          blockers.push(`${linkedSettlements.length} settlement record(s)`);
        }
        return {
          ok: false,
          error: `${member.name} is still part of existing records. Edit or remove those first so balances stay accurate.`,
          blockers,
        };
      }

      // Delete from Supabase first (with select('id') to catch silent RLS 0-row deletes!)
      if (supabase) {
        const { data, error } = await supabase
          .from('trip_members')
          .delete()
          .eq('id', memberId)
          .select('id');

        if (error) {
          return {
            ok: false,
            error: error.message.includes('foreign key')
              ? `${member.name} is still referenced by expenses or settlements in the database.`
              : error.message,
          };
        }
        if (!data || data.length === 0) {
          return {
            ok: false,
            error: 'Could not remove member. Only trip admins have permission to remove members.',
          };
        }

        void supabase.from('activity_logs').insert({
          trip_id: member.tripId,
          actor_name: state.currentUser.name,
          actor_id: state.currentUser.id || null,
          action_type: 'member_removed',
          summary: `Removed ${member.name} from trip`,
        });
      }

      setState((prev) => ({
        ...prev,
        members: prev.members.filter((m) => m.id !== memberId),
        activities: [
          {
            id: makeId('act'),
            tripId: member.tripId,
            actorName: prev.currentUser.name,
            actionType: 'member_removed',
            summary: `Removed ${member.name} from trip`,
            createdAt: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      }));
      pushToast(`${member.name} removed from trip`, 'info');
      return { ok: true };
    },
    [pushToast, state.currentUser.id, state.currentUser.name, state.expenses, state.members, state.settlements, state.trips]
  );

  const createInvitation = useCallback(
    (tripId: string, email?: string, role: MemberRole = 'member'): Invitation => {
      const id = isSupabaseConfigured ? crypto.randomUUID() : makeId('inv');
      const code = `TS${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const invite: Invitation = {
        id,
        tripId,
        code,
        invitedEmail: email?.trim() || undefined,
        role,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        invitations: [invite, ...prev.invitations],
      }));
      if (supabase && state.currentUser.id) {
        void supabase
          .from('invitations')
          .insert({
            id,
            trip_id: tripId,
            invite_code: code,
            invited_email: invite.invitedEmail ?? null,
            role,
            status: 'pending',
            created_by: state.currentUser.id,
          })
          .then(({ error }) => {
            if (error) {
              setState((prev) => ({
                ...prev,
                invitations: prev.invitations.filter((i) => i.id !== id),
              }));
              pushToast(error.message, 'error');
            }
          });
      }
      pushToast(`Invite code ${code} created`);
      return invite;
    },
    [pushToast, state.currentUser.id]
  );

  const revokeInvitation = useCallback(
    (inviteId: string) => {
      const prevInv = state.invitations.find((i) => i.id === inviteId);
      setState((prev) => ({
        ...prev,
        invitations: prev.invitations.map((i) =>
          i.id === inviteId ? { ...i, status: 'revoked' } : i
        ),
      }));
      if (supabase) {
        void supabase
          .from('invitations')
          .update({ status: 'revoked' })
          .eq('id', inviteId)
          .select('id')
          .then(({ data, error }) => {
            if (error || !data || data.length === 0) {
              if (prevInv) {
                setState((prev) => ({
                  ...prev,
                  invitations: prev.invitations.map((i) =>
                    i.id === inviteId ? prevInv : i
                  ),
                }));
              }
              pushToast(error?.message || 'Only trip admins can revoke invites.', 'error');
              return;
            }
            pushToast('Invitation revoked', 'info');
          });
        return;
      }
      pushToast('Invitation revoked', 'info');
    },
    [pushToast, state.invitations]
  );

  const joinTripByCode = useCallback(
    async (
      code: string,
      memberName?: string
    ): Promise<{ ok: boolean; error?: string; tripName?: string; tripId?: string }> => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) {
        return { ok: false, error: 'Please enter an invite code.' };
      }

      if (supabase && state.currentUser.id) {
        const { data: joinedTripId, error } = await supabase.rpc('join_trip_by_invite_code', {
          p_code: normalized,
          p_display_name: memberName?.trim() || state.currentUser.name,
        });
        if (error) {
          return { ok: false, error: error.message };
        }
        await syncFromCloud(state.currentUser.id);
        const tripIdStr = joinedTripId ? String(joinedTripId) : undefined;
        if (tripIdStr) {
          setState((prev) => ({ ...prev, activeTripId: tripIdStr }));
        }
        return { ok: true, tripId: tripIdStr };
      }

      const invite = state.invitations.find(
        (i) => i.code.toUpperCase() === normalized && i.status === 'pending'
      );
      if (!invite) {
        return { ok: false, error: 'Invalid or expired invite code.' };
      }
      const trip = state.trips.find((t) => t.id === invite.tripId);
      if (!trip) {
        return { ok: false, error: 'Trip associated with this invite no longer exists.' };
      }
      addMember(trip.id, {
        name: memberName?.trim() || state.currentUser.name,
        email: state.currentUser.email,
        role: invite.role,
      });
      setState((prev) => ({
        ...prev,
        activeTripId: trip.id,
        invitations: prev.invitations.map((i) =>
          i.id === invite.id ? { ...i, status: 'accepted' } : i
        ),
      }));
      return { ok: true, tripName: trip.name, tripId: trip.id };
    },
    [addMember, state.currentUser, state.invitations, state.trips, syncFromCloud]
  );

  const addExpense = useCallback(
    (input: ExpenseInput): { ok: boolean; error?: string; expense?: Expense } => {
      if (!activeTrip) return { ok: false, error: 'No active trip selected.' };
      if (input.amount <= 0) return { ok: false, error: 'Amount must be positive.' };
      if (input.participants.length === 0) {
        return { ok: false, error: 'Select at least one participant.' };
      }
      const key = input.idempotencyKey ?? makeId('ekey');
      if (recentKeysRef.current.has(key) || state.expenses.some((e) => e.idempotencyKey === key)) {
        return { ok: false, error: 'Duplicate expense submission prevented.' };
      }
      recentKeysRef.current.add(key);

      const now = new Date().toISOString();
      const expenseId = isSupabaseConfigured ? crypto.randomUUID() : makeId('exp');
      const normalizedPayers =
        input.payers && input.payers.length > 0
          ? input.payers.filter((p) => p.amountPaid > 0).map((p) => ({
              memberId: p.memberId,
              amountPaid: round2(p.amountPaid),
            }))
          : [{ memberId: input.paidByMemberId, amountPaid: round2(input.amount) }];
      const primaryPayerId =
        [...normalizedPayers].sort((a, b) => b.amountPaid - a.amountPaid)[0]?.memberId ??
        input.paidByMemberId;

      const expense: Expense = {
        id: expenseId,
        tripId: activeTrip.id,
        title: input.title.trim(),
        description: input.description.trim(),
        amount: round2(input.amount),
        category: input.category,
        paidByMemberId: primaryPayerId,
        payers: normalizedPayers,
        splitMethod: input.splitMethod,
        participants: input.participants,
        expenseDate: input.expenseDate,
        notes: input.notes?.trim() || undefined,
        receiptDataUrl: input.receiptDataUrl,
        receiptName: input.receiptName,
        createdBy: state.currentUser.id,
        idempotencyKey: key,
        createdAt: now,
        updatedAt: now,
      };
      const payerName =
        normalizedPayers.length > 1
          ? `${state.members.find((m) => m.id === primaryPayerId)?.name ?? 'Member'} +${normalizedPayers.length - 1}`
          : state.members.find((m) => m.id === primaryPayerId)?.name ?? state.currentUser.name;
      const amtLabel = formatMoney(expense.amount, activeTrip.currency);

      setState((prev) => ({
        ...prev,
        expenses: [expense, ...prev.expenses],
        activities: [
          {
            id: makeId('act'),
            tripId: activeTrip.id,
            actorName: payerName,
            actionType: 'expense_added',
            summary: `Added "${expense.title}" (${amtLabel}) • ${expense.splitMethod} split`,
            createdAt: now,
          },
          ...prev.activities,
        ],
        notifications: [
          {
            id: makeId('notif'),
            tripId: activeTrip.id,
            title: `Expense added in ${activeTrip.name}`,
            body: `${payerName} added ${expense.title} (${amtLabel}).`,
            isRead: false,
            createdAt: now,
          },
          ...prev.notifications,
        ],
      }));

      if (supabase && state.currentUser.id) {
        void (async () => {
          try {
            let receiptUrl = input.receiptDataUrl;
            if (receiptUrl?.startsWith('data:')) {
              receiptUrl = await uploadDataUrlToStorage(
                'receipts',
                activeTrip.id,
                receiptUrl,
                input.receiptName ?? 'receipt.jpg'
              );
            }
            const { error: eErr } = await supabase.from('expenses').insert({
              id: expenseId,
              trip_id: activeTrip.id,
              title: expense.title,
              description: expense.description,
              amount: expense.amount,
              category: expense.category,
              paid_by_member_id: expense.paidByMemberId,
              split_method: expense.splitMethod,
              expense_date: expense.expenseDate,
              notes: expense.notes ?? '',
              receipt_url: receiptUrl ?? null,
              created_by: state.currentUser.id,
              idempotency_key: key,
            });
            if (eErr) throw eErr;
            const { error: pErr } = await supabase.from('expense_participants').insert(
              expense.participants.map((p) => ({
                expense_id: expenseId,
                member_id: p.memberId,
                share_amount: p.shareAmount,
                share_percentage: p.percentage ?? null,
                share_weight: p.shares ?? null,
              }))
            );
            if (pErr) throw pErr;
            const { error: payErr } = await supabase.from('expense_payers').insert(
              normalizedPayers.map((p) => ({
                expense_id: expenseId,
                member_id: p.memberId,
                amount_paid: p.amountPaid,
              }))
            );
            if (payErr) throw payErr;
            await supabase.from('activity_logs').insert({
              trip_id: activeTrip.id,
              actor_name: payerName,
              actor_id: state.currentUser.id,
              action_type: 'expense_added',
              summary: `Added "${expense.title}" (${amtLabel}) • ${expense.splitMethod} split`,
            });
          } catch (err) {
            pushToast(err instanceof Error ? err.message : 'Failed to save expense', 'error');
            if (state.currentUser.id) void syncFromCloud(state.currentUser.id);
          }
        })();
      }

      pushToast(`Added ${expense.title} (${amtLabel})`);
      return { ok: true, expense };
    },
    [activeTrip, pushToast, state.currentUser.id, state.currentUser.name, state.expenses, state.members, syncFromCloud]
  );

  const updateExpense = useCallback(
    (expenseId: string, input: ExpenseInput): { ok: boolean; error?: string } => {
      if (input.amount <= 0) return { ok: false, error: 'Amount must be positive.' };
      if (input.participants.length === 0) {
        return { ok: false, error: 'Select at least one participant.' };
      }
      const existing = state.expenses.find((e) => e.id === expenseId);
      if (!existing) return { ok: false, error: 'Expense not found.' };
      const now = new Date().toISOString();
      const trip = state.trips.find((t) => t.id === existing.tripId);
      const amtLabel = formatMoney(input.amount, trip?.currency ?? 'INR');
      const normalizedPayers =
        input.payers && input.payers.length > 0
          ? input.payers.filter((p) => p.amountPaid > 0).map((p) => ({
              memberId: p.memberId,
              amountPaid: round2(p.amountPaid),
            }))
          : [{ memberId: input.paidByMemberId, amountPaid: round2(input.amount) }];
      const primaryPayerId =
        [...normalizedPayers].sort((a, b) => b.amountPaid - a.amountPaid)[0]?.memberId ??
        input.paidByMemberId;

      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((e) =>
          e.id === expenseId
            ? {
                ...e,
                title: input.title.trim(),
                description: input.description.trim(),
                amount: round2(input.amount),
                category: input.category,
                paidByMemberId: primaryPayerId,
                payers: normalizedPayers,
                splitMethod: input.splitMethod,
                participants: input.participants,
                expenseDate: input.expenseDate,
                notes: input.notes?.trim() || undefined,
                receiptDataUrl: input.receiptDataUrl,
                receiptName: input.receiptName,
                updatedAt: now,
              }
            : e
        ),
        activities: [
          {
            id: makeId('act'),
            tripId: existing.tripId,
            actorName: prev.currentUser.name,
            actionType: 'expense_updated',
            summary: `Updated "${input.title.trim()}" (${amtLabel})`,
            createdAt: now,
          },
          ...prev.activities,
        ],
      }));

      if (supabase) {
        void (async () => {
          try {
            let receiptUrl = input.receiptDataUrl;
            if (receiptUrl?.startsWith('data:')) {
              receiptUrl = await uploadDataUrlToStorage(
                'receipts',
                existing.tripId,
                receiptUrl,
                input.receiptName ?? 'receipt.jpg'
              );
            }
            const { error } = await supabase
              .from('expenses')
              .update({
                title: input.title.trim(),
                description: input.description.trim(),
                amount: round2(input.amount),
                category: input.category,
                paid_by_member_id: primaryPayerId,
                split_method: input.splitMethod,
                expense_date: input.expenseDate,
                notes: input.notes?.trim() ?? '',
                receipt_url: receiptUrl ?? null,
              })
              .eq('id', expenseId);
            if (error) throw error;
            const { error: delErr } = await supabase
              .from('expense_participants')
              .delete()
              .eq('expense_id', expenseId);
            if (delErr) throw delErr;
            const { error: insErr } = await supabase.from('expense_participants').insert(
              input.participants.map((p) => ({
                expense_id: expenseId,
                member_id: p.memberId,
                share_amount: p.shareAmount,
                share_percentage: p.percentage ?? null,
                share_weight: p.shares ?? null,
              }))
            );
            if (insErr) throw insErr;
            const { error: delPayErr } = await supabase
              .from('expense_payers')
              .delete()
              .eq('expense_id', expenseId);
            if (delPayErr) throw delPayErr;
            const { error: insPayErr } = await supabase.from('expense_payers').insert(
              normalizedPayers.map((p) => ({
                expense_id: expenseId,
                member_id: p.memberId,
                amount_paid: p.amountPaid,
              }))
            );
            if (insPayErr) throw insPayErr;
          } catch (err) {
            pushToast(err instanceof Error ? err.message : 'Failed to update expense', 'error');
            if (state.currentUser.id) void syncFromCloud(state.currentUser.id);
          }
        })();
      }
      pushToast('Expense updated');
      return { ok: true };
    },
    [pushToast, state.currentUser.id, state.expenses, state.trips, syncFromCloud]
  );

  const deleteExpense = useCallback(
    (expenseId: string) => {
      const existing = state.expenses.find((e) => e.id === expenseId);
      if (!existing) return;
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
        activities: [
          {
            id: makeId('act'),
            tripId: existing.tripId,
            actorName: prev.currentUser.name,
            actionType: 'expense_deleted',
            summary: `Deleted expense "${existing.title}"`,
            createdAt: now,
          },
          ...prev.activities,
        ],
      }));
      const sb = supabase;
      if (sb) {
        void sb
          .from('expenses')
          .delete()
          .eq('id', expenseId)
          .select('id')
          .then(({ data, error }) => {
            if (error || !data || data.length === 0) {
              setState((prev) => ({ ...prev, expenses: [existing, ...prev.expenses] }));
              pushToast(
                error?.message || 'Only the expense creator or a trip admin can delete this expense.',
                'error'
              );
              return;
            }
            if (state.currentUser.id) {
              void sb.from('activity_logs').insert({
                trip_id: existing.tripId,
                actor_name: state.currentUser.name,
                actor_id: state.currentUser.id,
                action_type: 'expense_deleted',
                summary: `Deleted expense "${existing.title}"`,
              });
            }
            pushToast(`Deleted "${existing.title}"`, 'info');
          });
        return;
      }
      pushToast(`Deleted "${existing.title}"`, 'info');
    },
    [pushToast, state.currentUser.id, state.currentUser.name, state.expenses]
  );

  const recordSettlement = useCallback(
    (input: SettlementInput): { ok: boolean; error?: string } => {
      if (!activeTrip) return { ok: false, error: 'No active trip selected.' };
      if (input.fromMemberId === input.toMemberId) {
        return { ok: false, error: 'Sender and receiver must be different members.' };
      }
      if (input.amount <= 0) {
        return { ok: false, error: 'Settlement amount must be greater than zero.' };
      }
      const key =
        input.idempotencyKey ??
        `${activeTrip.id}_${input.fromMemberId}_${input.toMemberId}_${round2(input.amount)}_${input.paymentDate}`;
      if (
        recentKeysRef.current.has(key) ||
        state.settlements.some((s) => s.idempotencyKey === key)
      ) {
        return {
          ok: false,
          error: 'A matching settlement for this exact amount and date was already recorded.',
        };
      }
      recentKeysRef.current.add(key);

      const now = new Date().toISOString();
      const settlementId = isSupabaseConfigured ? crypto.randomUUID() : makeId('set');
      const settlement: Settlement = {
        id: settlementId,
        tripId: activeTrip.id,
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        amount: round2(input.amount),
        paymentDate: input.paymentDate,
        notes: input.notes?.trim() || undefined,
        status: input.status ?? 'completed',
        idempotencyKey: key,
        createdBy: state.currentUser.id,
        createdAt: now,
      };
      const fromName = state.members.find((m) => m.id === input.fromMemberId)?.name ?? 'Member';
      const toName = state.members.find((m) => m.id === input.toMemberId)?.name ?? 'Member';
      const amtLabel = formatMoney(settlement.amount, activeTrip.currency);

      setState((prev) => ({
        ...prev,
        settlements: [settlement, ...prev.settlements],
        activities: [
          {
            id: makeId('act'),
            tripId: activeTrip.id,
            actorName: fromName,
            actionType: 'settlement_recorded',
            summary: `${fromName} settled ${amtLabel} with ${toName}`,
            createdAt: now,
          },
          ...prev.activities,
        ],
      }));

      const sb = supabase;
      if (sb && state.currentUser.id) {
        void sb
          .from('settlements')
          .insert({
            id: settlementId,
            trip_id: activeTrip.id,
            from_member_id: settlement.fromMemberId,
            to_member_id: settlement.toMemberId,
            amount: settlement.amount,
            payment_date: settlement.paymentDate,
            notes: settlement.notes ?? '',
            status: settlement.status,
            idempotency_key: key,
            created_by: state.currentUser.id,
          })
          .then(({ error }) => {
            if (error) {
              recentKeysRef.current.delete(key);
              setState((prev) => ({
                ...prev,
                settlements: prev.settlements.filter((s) => s.id !== settlementId),
              }));
              pushToast(error.message, 'error');
              return;
            }
            void sb.from('activity_logs').insert({
              trip_id: activeTrip.id,
              actor_name: fromName,
              actor_id: state.currentUser.id,
              action_type: 'settlement_recorded',
              summary: `${fromName} settled ${amtLabel} with ${toName}`,
            });
          });
      }
      pushToast(`Recorded payment: ${fromName} → ${toName} (${amtLabel})`);
      return { ok: true };
    },
    [activeTrip, pushToast, state.currentUser.id, state.members, state.settlements]
  );

  const markSettlementCompleted = useCallback(
    (settlementId: string) => {
      setState((prev) => ({
        ...prev,
        settlements: prev.settlements.map((s) =>
          s.id === settlementId ? { ...s, status: 'completed' } : s
        ),
      }));
      if (supabase) {
        void supabase
          .from('settlements')
          .update({ status: 'completed' })
          .eq('id', settlementId)
          .select('id')
          .then(({ data, error }) => {
            if (error || !data || data.length === 0) {
              setState((prev) => ({
                ...prev,
                settlements: prev.settlements.map((s) =>
                  s.id === settlementId ? { ...s, status: 'pending' } : s
                ),
              }));
              pushToast(error?.message || 'Permission denied updating settlement.', 'error');
              return;
            }
            pushToast('Payment marked completed');
          });
        return;
      }
      pushToast('Payment marked completed');
    },
    [pushToast]
  );

  const deleteSettlement = useCallback(
    (settlementId: string) => {
      const existing = state.settlements.find((s) => s.id === settlementId);
      if (existing) {
        recentKeysRef.current.delete(existing.idempotencyKey);
      }
      setState((prev) => ({
        ...prev,
        settlements: prev.settlements.filter((s) => s.id !== settlementId),
      }));
      if (supabase) {
        void supabase
          .from('settlements')
          .delete()
          .eq('id', settlementId)
          .select('id')
          .then(({ data, error }) => {
            if (error || !data || data.length === 0) {
              if (existing) {
                recentKeysRef.current.add(existing.idempotencyKey);
                setState((prev) => ({ ...prev, settlements: [existing, ...prev.settlements] }));
              }
              pushToast(error?.message || 'Only admins or creator can delete settlements.', 'error');
              return;
            }
            pushToast('Settlement removed', 'info');
          });
        return;
      }
      pushToast('Settlement removed', 'info');
    },
    [pushToast, state.settlements]
  );

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    }));
    if (supabase) {
      void supabase.from('notifications').update({ is_read: true }).eq('id', id);
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, isRead: true })),
    }));
    if (supabase && state.currentUser.id) {
      void supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', state.currentUser.id)
        .eq('is_read', false);
    }
    pushToast('All notifications marked as read', 'info');
  }, [pushToast, state.currentUser.id]);

  const clearWorkspaceData = useCallback(() => {
    recentKeysRef.current.clear();
    localStorage.removeItem(STORAGE_KEY);
    setState((prev) => ({
      ...createEmptyState(),
      theme: prev.theme,
      currentUser: prev.currentUser,
      isAuthenticated: prev.isAuthenticated,
    }));
    pushToast('Local workspace cleared', 'info');
  }, [pushToast]);

  const value: TripSpendContextValue = {
    state,
    activeTrip,
    tripMembers,
    tripExpenses,
    tripSettlements,
    tripInvitations,
    tripActivities,
    balances,
    debtSuggestions,
    totalSpent,
    remainingBudget,
    budgetUtilization,
    unreadCount,
    isSupabaseReady: isSupabaseConfigured,
    isCloudLoading,
    toasts,
    dismissToast,
    pushToast,
    toggleTheme,
    setTheme,
    updateProfile,
    startLocalAccount,
    signInWithSupabase,
    signUpWithSupabase,
    sendPasswordReset,
    signInWithGoogle,
    signOut,
    selectTrip,
    createTrip,
    updateTrip,
    deleteTrip,
    setTripCurrency,
    addMember,
    updateMemberRole,
    removeMember,
    createInvitation,
    revokeInvitation,
    joinTripByCode,
    addExpense,
    updateExpense,
    deleteExpense,
    recordSettlement,
    markSettlementCompleted,
    deleteSettlement,
    markNotificationRead,
    markAllNotificationsRead,
    clearWorkspaceData,
  };

  return <TripSpendContext.Provider value={value}>{children}</TripSpendContext.Provider>;
}

export function useTripSpend() {
  const ctx = useContext(TripSpendContext);
  if (!ctx) throw new Error('useTripSpend must be used within TripSpendProvider');
  return ctx;
}
