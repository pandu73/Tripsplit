export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SGD';

export type TripStatus = 'upcoming' | 'active' | 'completed' | 'closed';

export type MemberRole = 'admin' | 'member';

export type MemberStatus = 'active' | 'left';

export type TravelMode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walking';

export type StopType = 'origin' | 'intermediate' | 'destination';

export type ExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other';

export type SplitType = 'equal' | 'exact';

export type SettlementStatus = 'pending' | 'confirmed';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  upiId?: string | null;
}

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  baseCurrency: CurrencyCode;
  status: TripStatus;
  overallBudgetPaise?: number | null;
  perPersonBudgetPaise?: number | null;
  createdBy: string;
  closedAt?: string | null;
  version: number;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TripMember {
  id: string;
  tripId: string;
  userId?: string | null;
  displayName: string;
  email?: string | null;
  upiId?: string | null;
  role: MemberRole;
  status: MemberStatus;
  joinedAt: string; // ISO 8601 timestamp
  leftAt?: string | null; // ISO 8601 timestamp or null if active
}

export interface TripInvitation {
  id: string;
  tripId: string;
  code: string;
  createdBy: string;
  expiresAt?: string | null;
  maxUses?: number | null;
  useCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface TripStop {
  id: string;
  tripId: string;
  position: number;
  name: string;
  stopType: StopType;
  latitude?: number | null;
  longitude?: number | null;
  plannedArrival?: string | null;
  plannedDeparture?: string | null;
  durationHours?: number | null;
  travelModeToNext?: TravelMode | null;
  notes?: string | null;
  suggestedPlaces?: string[];
  suggestedFood?: string[];
  version: number;
}

export interface ExpenseShare {
  memberId: string;
  sharePaise: number;
  isOverride?: boolean;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amountPaise: number;
  category: ExpenseCategory;
  expenseDate: string; // ISO 8601 timestamp
  paidByMemberId: string;
  splitType: SplitType;
  isFixedAdvance: boolean;
  description?: string | null;
  hasAdminOverride: boolean;
  overrideNote?: string | null;
  shares: ExpenseShare[];
  version: number;
  createdBy?: string | null;
  createdAt: string;
}

export interface SettlementRecord {
  id: string;
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amountPaise: number;
  status: SettlementStatus;
  paymentMethod?: string;
  referenceNote?: string | null;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
  createdAt: string;
}

export interface CategoryBudget {
  category: ExpenseCategory;
  limitPaise: number;
}

export interface ActivityLog {
  id: string;
  tripId: string;
  actorUserId?: string | null;
  actorName: string;
  actionType: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface TripBundle {
  trip: Trip;
  members: TripMember[];
  invitations: TripInvitation[];
  stops: TripStop[];
  expenses: Expense[];
  settlements: SettlementRecord[];
  budgets: CategoryBudget[];
  activities: ActivityLog[];
}
