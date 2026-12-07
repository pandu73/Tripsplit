import type { TripInvitation, TripMember } from '@/types/domain';
import { parseTimestampMs } from './eligibility';

export type TripAction =
  | 'view_trip'
  | 'add_expense'
  | 'edit_route'
  | 'confirm_settlement'
  | 'override_expense_participation'
  | 'manage_members'
  | 'manage_invitations'
  | 'update_trip_settings'
  | 'close_trip';

const ADMIN_ONLY_ACTIONS = new Set<TripAction>([
  'override_expense_participation',
  'manage_members',
  'manage_invitations',
  'update_trip_settings',
  'close_trip',
]);

/**
 * Deterministic RBAC authorization check mirroring Supabase RLS policies.
 */
export function canPerformTripAction(
  member: TripMember | null | undefined,
  action: TripAction
): boolean {
  if (!member) return false;
  if (ADMIN_ONLY_ACTIONS.has(action)) {
    return member.role === 'admin';
  }
  return true;
}

export interface InvitationValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validates whether a join code / invitation link can be redeemed at `nowIso`.
 */
export function validateInvitation(
  invitation: TripInvitation | null | undefined,
  nowIso: string = new Date().toISOString()
): InvitationValidationResult {
  if (!invitation) {
    return { valid: false, reason: 'Invitation code not found.' };
  }
  if (!invitation.isActive) {
    return { valid: false, reason: 'This invitation link has been revoked.' };
  }
  if (invitation.expiresAt) {
    const nowMs = parseTimestampMs(nowIso, 'nowIso');
    const expMs = parseTimestampMs(invitation.expiresAt, 'expiresAt');
    if (nowMs > expMs) {
      return { valid: false, reason: 'This invitation link has expired.' };
    }
  }
  if (invitation.maxUses != null && invitation.useCount >= invitation.maxUses) {
    return { valid: false, reason: 'This invitation link has reached its maximum uses.' };
  }
  return { valid: true };
}
