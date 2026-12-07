import type { ExpenseShare, MemberRole, SplitType, TripMember } from '@/types/domain';
import { assertSafePaise } from './money';
import { validateParticipantSelection } from './eligibility';

/**
 * Deterministic Equal Split in integer paise.
 * - Sorts participant IDs lexicographically for 100% deterministic remainder assignment.
 * - Remainder paise (amountPaise % n) are distributed +1 paise to the first `remainder` members.
 * - Guarantees SUM(shares) === amountPaise with zero floating-point operations.
 */
export function splitEqualPaise(
  amountPaise: number,
  participantMemberIds: string[],
  overriddenIds: ReadonlySet<string> = new Set()
): ExpenseShare[] {
  assertSafePaise(amountPaise, 'amountPaise');
  if (amountPaise <= 0) {
    throw new Error('Expense amount must be strictly greater than zero.');
  }

  const uniqueSorted = Array.from(new Set(participantMemberIds)).sort();
  const count = uniqueSorted.length;
  if (count === 0) {
    throw new Error('At least one participant is required for an equal split.');
  }

  const baseShare = Math.floor(amountPaise / count);
  const remainder = amountPaise % count;

  const shares: ExpenseShare[] = uniqueSorted.map((memberId, index) => ({
    memberId,
    sharePaise: baseShare + (index < remainder ? 1 : 0),
    isOverride: overriddenIds.has(memberId),
  }));

  const sum = shares.reduce((acc, s) => acc + s.sharePaise, 0);
  if (sum !== amountPaise) {
    throw new Error(`Invariant violation: split sum (${sum}) !== amount (${amountPaise})`);
  }

  return shares;
}

/**
 * Exact Amount Split in integer paise.
 * Validates non-negative integer shares, unique participants, and exact sum equality.
 */
export function splitExactPaise(
  amountPaise: number,
  exactShares: ExpenseShare[],
  overriddenIds: ReadonlySet<string> = new Set()
): ExpenseShare[] {
  assertSafePaise(amountPaise, 'amountPaise');
  if (amountPaise <= 0) {
    throw new Error('Expense amount must be strictly greater than zero.');
  }
  if (exactShares.length === 0) {
    throw new Error('Exact split requires at least one participant share.');
  }

  const seen = new Set<string>();
  let total = 0;

  const normalized: ExpenseShare[] = exactShares.map((s) => {
    if (seen.has(s.memberId)) {
      throw new Error(`Duplicate participant "${s.memberId}" in exact split.`);
    }
    seen.add(s.memberId);
    assertSafePaise(s.sharePaise, `sharePaise(${s.memberId})`);
    if (s.sharePaise < 0) {
      throw new Error(`Share for "${s.memberId}" cannot be negative.`);
    }
    total += s.sharePaise;
    return {
      memberId: s.memberId,
      sharePaise: s.sharePaise,
      isOverride: Boolean(s.isOverride || overriddenIds.has(s.memberId)),
    };
  });

  if (total !== amountPaise) {
    const diff = amountPaise - total;
    throw new Error(
      `Exact split shares total ${total} paise, which does not match expense amount ${amountPaise} paise (difference: ${diff} paise).`
    );
  }

  return normalized;
}

export interface BuildExpenseSharesInput {
  amountPaise: number;
  expenseDate: string;
  splitType: SplitType;
  members: TripMember[];
  selectedMemberIds: string[];
  exactShares?: ExpenseShare[];
  isFixedAdvance?: boolean;
  allowAdminOverride?: boolean;
  actorRole?: MemberRole;
}

/**
 * End-to-end deterministic share builder that enforces participation eligibility,
 * fixed advance expense rules, admin overrides, and exact paise conservation.
 */
export function buildExpenseShares(input: BuildExpenseSharesInput): {
  shares: ExpenseShare[];
  hasAdminOverride: boolean;
  overriddenMemberIds: string[];
} {
  const participantIds =
    input.splitType === 'exact' && input.exactShares
      ? input.exactShares.map((s) => s.memberId)
      : input.selectedMemberIds;

  const validation = validateParticipantSelection({
    members: input.members,
    expenseDate: input.expenseDate,
    selectedMemberIds: participantIds,
    isFixedAdvance: input.isFixedAdvance,
    allowAdminOverride: input.allowAdminOverride,
    actorRole: input.actorRole,
  });

  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid participant selection');
  }

  const overriddenSet = new Set(validation.overriddenMemberIds);

  const shares =
    input.splitType === 'equal'
      ? splitEqualPaise(input.amountPaise, participantIds, overriddenSet)
      : splitExactPaise(input.amountPaise, input.exactShares ?? [], overriddenSet);

  return {
    shares,
    hasAdminOverride: validation.overriddenMemberIds.length > 0,
    overriddenMemberIds: validation.overriddenMemberIds,
  };
}
