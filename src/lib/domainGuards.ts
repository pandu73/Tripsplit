import {
  CURRENCY_CODES,
  EXPENSE_CATEGORIES,
  MEMBER_ROLES,
  TRAVEL_MODES,
} from '@/types/domain';
import type {
  CurrencyCode,
  ExpenseCategory,
  MemberRole,
  TravelMode,
} from '@/types/domain';

/**
 * Narrows form values to supported currency codes before storing them.
 */
export function isCurrencyCode(value: string): value is CurrencyCode {
  return CURRENCY_CODES.some((currency) => currency === value);
}

/**
 * Narrows form values to supported expense categories.
 */
export function isExpenseCategory(value: string): value is ExpenseCategory {
  return EXPENSE_CATEGORIES.some((category) => category === value);
}

/**
 * Narrows form values to supported member roles.
 */
export function isMemberRole(value: string): value is MemberRole {
  return MEMBER_ROLES.some((role) => role === value);
}

/**
 * Narrows form values to supported route travel modes.
 */
export function isTravelMode(value: string): value is TravelMode {
  return TRAVEL_MODES.some((mode) => mode === value);
}
