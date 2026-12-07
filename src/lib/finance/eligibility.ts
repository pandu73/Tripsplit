import type { MemberRole, TripMember } from '@/types/domain';

/**
 * Explicit Timestamp Boundary Policy:
 * A member is eligible by default for an expense at `expenseDate` iff:
 *   joined_at <= expense_date
 *   AND (left_at IS NULL OR expense_date <= left_at)
 *
 * Comparisons are performed in exact UTC epoch milliseconds (inclusive boundaries).
 */
export function parseTimestampMs(iso: string, label = 'timestamp'): number {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid ISO timestamp for ${label}: "${iso}"`);
  }
  return ms;
}

export function isMemberEligibleForExpense(
  member: Pick<TripMember, 'joinedAt' | 'leftAt' | 'status'>,
  expenseDate: string
): boolean {
  const expMs = parseTimestampMs(expenseDate, 'expenseDate');
  const joinMs = parseTimestampMs(member.joinedAt, 'joinedAt');

  if (expMs < joinMs) {
    return false;
  }

  if (member.leftAt) {
    const leftMs = parseTimestampMs(member.leftAt, 'leftAt');
    if (expMs > leftMs) {
      return false;
    }
  }

  return true;
}

export function getEligibleMembers(
  members: TripMember[],
  expenseDate: string
): TripMember[] {
  return members.filter((m) => isMemberEligibleForExpense(m, expenseDate));
}

export interface EligibilityValidationResult {
  valid: boolean;
  eligibleSelectedIds: string[];
  overriddenMemberIds: string[];
  error?: string;
}

/**
 * Validates selected participants against membership intervals.
 * - Late joiners or early leavers cannot be included unless `allowAdminOverride` is true
 *   AND `actorRole === 'admin'`.
 */
export function validateParticipantSelection(params: {
  members: TripMember[];
  expenseDate: string;
  selectedMemberIds: string[];
  isFixedAdvance?: boolean;
  allowAdminOverride?: boolean;
  actorRole?: MemberRole;
}): EligibilityValidationResult {
  const {
    members,
    expenseDate,
    selectedMemberIds,
    isFixedAdvance = false,
    allowAdminOverride = false,
    actorRole = 'member',
  } = params;

  const uniqueIds = Array.from(new Set(selectedMemberIds));
  if (uniqueIds.length === 0) {
    return {
      valid: false,
      eligibleSelectedIds: [],
      overriddenMemberIds: [],
      error: 'At least one participant must be selected for an expense.',
    };
  }

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const eligibleSelectedIds: string[] = [];
  const overriddenMemberIds: string[] = [];

  for (const id of uniqueIds) {
    const member = memberMap.get(id);
    if (!member) {
      return {
        valid: false,
        eligibleSelectedIds: [],
        overriddenMemberIds: [],
        error: `Selected participant "${id}" is not a member of this trip.`,
      };
    }

    // Fixed advance expenses (e.g. pre-booked hotels/tickets) allow explicitly selecting intended members up front
    if (isFixedAdvance || isMemberEligibleForExpense(member, expenseDate)) {
      eligibleSelectedIds.push(id);
    } else {
      overriddenMemberIds.push(id);
    }
  }

  if (overriddenMemberIds.length > 0) {
    if (!allowAdminOverride || actorRole !== 'admin') {
      const names = overriddenMemberIds
        .map((id) => memberMap.get(id)?.displayName ?? id)
        .join(', ');
      return {
        valid: false,
        eligibleSelectedIds,
        overriddenMemberIds,
        error: `Member(s) ${names} were not active on the expense date. Only a Trip Admin can explicitly override participation.`,
      };
    }
  }

  return {
    valid: true,
    eligibleSelectedIds,
    overriddenMemberIds,
  };
}
