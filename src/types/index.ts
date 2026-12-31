export type TripStatus = 'active' | 'completed' | 'archived';

export type MemberRole = 'admin' | 'member' | 'viewer';

export type ExpenseCategory =
  | 'accommodation'
  | 'food'
  | 'transportation'
  | 'fuel'
  | 'shopping'
  | 'activities'
  | 'tickets'
  | 'groceries'
  | 'other';

export type SplitMethod = 'equal' | 'custom' | 'percentage' | 'shares';

export type SettlementStatus = 'pending' | 'completed';

export type CurrencyCode = 'INR' | 'EUR' | 'USD' | 'GBP' | 'JPY' | 'THB' | 'AED';

export type ThemeMode = 'dark' | 'light';

export type NavTab =
  | 'home'
  | 'trips'
  | 'expenses'
  | 'analytics'
  | 'groups'
  | 'settlements'
  | 'reports'
  | 'profile';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  defaultCurrency: CurrencyCode;
  authProvider: 'local' | 'email' | 'google';
}

export interface TripMember {
  id: string;
  tripId: string;
  userId?: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  color: string;
  role: MemberRole;
  joinedAt: string;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  description: string;
  startDate: string;
  endDate: string;
  budget: number;
  currency: CurrencyCode;
  coverImageUrl?: string;
  status: TripStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseParticipant {
  memberId: string;
  shareAmount: number;
  percentage?: number;
  shares?: number;
}

export interface ExpensePayer {
  memberId: string;
  amountPaid: number;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  description: string;
  amount: number;
  category: ExpenseCategory;
  paidByMemberId: string;
  payers?: ExpensePayer[];
  splitMethod: SplitMethod;
  participants: ExpenseParticipant[];
  expenseDate: string; // YYYY-MM-DD
  notes?: string;
  receiptDataUrl?: string;
  receiptName?: string;
  createdBy: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settlement {
  id: string;
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  paymentDate: string;
  notes?: string;
  status: SettlementStatus;
  idempotencyKey: string;
  createdBy: string;
  createdAt: string;
}

export interface Invitation {
  id: string;
  tripId: string;
  code: string;
  invitedEmail?: string;
  role: MemberRole;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  tripId?: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  tripId: string;
  actorName: string;
  actionType:
    | 'expense_added'
    | 'expense_updated'
    | 'expense_deleted'
    | 'settlement_recorded'
    | 'member_joined'
    | 'member_removed'
    | 'trip_created'
    | 'trip_updated';
  summary: string;
  createdAt: string;
}

export interface MemberBalance {
  member: TripMember;
  paid: number;
  actualShare: number;
  settlementsPaid: number;
  settlementsReceived: number;
  netBalance: number; // positive = should receive, negative = owes
}

export interface DebtSuggestion {
  fromMember: TripMember;
  toMember: TripMember;
  amount: number;
}

export interface AppState {
  currentUser: UserProfile;
  isAuthenticated: boolean;
  theme: ThemeMode;
  trips: Trip[];
  activeTripId: string;
  members: TripMember[];
  expenses: Expense[];
  settlements: Settlement[];
  invitations: Invitation[];
  notifications: NotificationItem[];
  activities: ActivityLog[];
}
