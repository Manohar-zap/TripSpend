import type {
  DebtSuggestion,
  Expense,
  ExpenseParticipant,
  ExpensePayer,
  MemberBalance,
  Settlement,
  SplitMethod,
  TripMember,
} from '../types';
import { round2 } from './utils';

/**
 * Returns normalized list of payers for an expense (supports multi-payer & legacy single-payer).
 */
export function getExpensePayers(expense: Expense): ExpensePayer[] {
  if (expense.payers && expense.payers.length > 0) {
    return expense.payers.filter((p) => p.amountPaid > 0);
  }
  return [{ memberId: expense.paidByMemberId, amountPaid: round2(expense.amount) }];
}

/**
 * Calculates per-member share amounts for an expense using the selected split method.
 * Guarantees exact penny/paisa reconciliation by assigning rounding drift to the last participant.
 */
export function calculateSplitParticipants(
  totalAmount: number,
  method: SplitMethod,
  selectedMemberIds: string[],
  customValues: Record<string, number>
): { participants: ExpenseParticipant[]; error: string | null } {
  const amount = round2(Number(totalAmount) || 0);
  if (amount <= 0) {
    return { participants: [], error: 'Expense amount must be greater than zero.' };
  }
  if (selectedMemberIds.length === 0) {
    return { participants: [], error: 'Select at least one member to split this expense.' };
  }

  if (method === 'equal') {
    const base = Math.floor((amount * 100) / selectedMemberIds.length) / 100;
    const remainder = round2(amount - base * selectedMemberIds.length);
    const participants: ExpenseParticipant[] = selectedMemberIds.map((memberId, index) => ({
      memberId,
      shareAmount: index === 0 ? round2(base + remainder) : base,
    }));
    return { participants, error: null };
  }

  if (method === 'custom') {
    const rawTotal = round2(
      selectedMemberIds.reduce((sum, id) => sum + (Number(customValues[id]) || 0), 0)
    );
    const participants: ExpenseParticipant[] = selectedMemberIds.map((memberId) => ({
      memberId,
      shareAmount: round2(Number(customValues[memberId]) || 0),
    }));
    if (participants.some((p) => p.shareAmount < 0)) {
      return { participants, error: 'Custom split amounts cannot be negative.' };
    }
    const diff = round2(amount - rawTotal);
    if (Math.abs(diff) > 0.01) {
      return {
        participants,
        error: `Custom amounts sum to ${rawTotal.toFixed(2)} instead of ${amount.toFixed(2)} (diff ${diff > 0 ? '+' : ''}${diff.toFixed(2)}).`,
      };
    }
    return { participants, error: null };
  }

  if (method === 'percentage') {
    const pctSum = round2(
      selectedMemberIds.reduce((sum, id) => sum + (Number(customValues[id]) || 0), 0)
    );
    if (selectedMemberIds.some((id) => (Number(customValues[id]) || 0) < 0)) {
      return { participants: [], error: 'Percentages cannot be negative.' };
    }
    if (Math.abs(pctSum - 100) > 0.05) {
      return {
        participants: [],
        error: `Percentages must total 100% (currently ${pctSum.toFixed(1)}%).`,
      };
    }
    let allocated = 0;
    const participants: ExpenseParticipant[] = selectedMemberIds.map((memberId, idx) => {
      const pct = Number(customValues[memberId]) || 0;
      const isLast = idx === selectedMemberIds.length - 1;
      const share = isLast ? round2(amount - allocated) : round2((amount * pct) / 100);
      allocated = round2(allocated + share);
      return {
        memberId,
        shareAmount: share,
        percentage: pct,
      };
    });
    return { participants, error: null };
  }

  // Share-based split
  const totalShares = selectedMemberIds.reduce(
    (sum, id) => sum + Math.max(0, Number(customValues[id]) || 0),
    0
  );
  if (totalShares <= 0) {
    return { participants: [], error: 'Total shares must be greater than zero.' };
  }
  let allocated = 0;
  const participants: ExpenseParticipant[] = selectedMemberIds.map((memberId, idx) => {
    const weight = Math.max(0, Number(customValues[memberId]) || 0);
    const isLast = idx === selectedMemberIds.length - 1;
    const share = isLast ? round2(amount - allocated) : round2((amount * weight) / totalShares);
    allocated = round2(allocated + share);
    return {
      memberId,
      shareAmount: share,
      shares: weight,
    };
  });
  return { participants, error: null };
}

/**
 * Computes member-by-member paid, actual share, settlements, and net balance.
 * Positive net balance = should receive money.
 * Negative net balance = owes money.
 */
export function calculateMemberBalances(
  members: TripMember[],
  expenses: Expense[],
  settlements: Settlement[]
): MemberBalance[] {
  const map = new Map<string, MemberBalance>();

  for (const member of members) {
    map.set(member.id, {
      member,
      paid: 0,
      actualShare: 0,
      settlementsPaid: 0,
      settlementsReceived: 0,
      netBalance: 0,
    });
  }

  for (const expense of expenses) {
    for (const entry of getExpensePayers(expense)) {
      const payer = map.get(entry.memberId);
      if (payer) {
        payer.paid = round2(payer.paid + entry.amountPaid);
      }
    }
    for (const part of expense.participants) {
      const target = map.get(part.memberId);
      if (target) {
        target.actualShare = round2(target.actualShare + part.shareAmount);
      }
    }
  }

  for (const s of settlements) {
    if (s.status !== 'completed') continue;
    const from = map.get(s.fromMemberId);
    const to = map.get(s.toMemberId);
    if (from) from.settlementsPaid = round2(from.settlementsPaid + s.amount);
    if (to) to.settlementsReceived = round2(to.settlementsReceived + s.amount);
  }

  return Array.from(map.values()).map((entry) => ({
    ...entry,
    netBalance: round2(
      entry.paid - entry.actualShare + entry.settlementsPaid - entry.settlementsReceived
    ),
  }));
}

/**
 * Greedy min-cash-flow simplification to produce minimum number of repayments.
 */
export function calculateSimplifiedDebts(balances: MemberBalance[]): DebtSuggestion[] {
  const debtors = balances
    .filter((b) => b.netBalance < -0.01)
    .map((b) => ({ member: b.member, remaining: Math.abs(b.netBalance) }))
    .sort((a, b) => b.remaining - a.remaining);

  const creditors = balances
    .filter((b) => b.netBalance > 0.01)
    .map((b) => ({ member: b.member, remaining: b.netBalance }))
    .sort((a, b) => b.remaining - a.remaining);

  const suggestions: DebtSuggestion[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = round2(Math.min(debtor.remaining, creditor.remaining));

    if (transfer > 0.01) {
      suggestions.push({
        fromMember: debtor.member,
        toMember: creditor.member,
        amount: transfer,
      });
    }

    debtor.remaining = round2(debtor.remaining - transfer);
    creditor.remaining = round2(creditor.remaining - transfer);

    if (debtor.remaining <= 0.01) i++;
    if (creditor.remaining <= 0.01) j++;
  }

  return suggestions;
}
