import type {
  CurrencyCode,
  ExpenseCategory,
  MemberRole,
  MemberStatus,
  SettlementStatus,
  SplitType,
  StopType,
  TravelMode,
  TripStatus,
} from './domain';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Required extends keyof Row = never> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

type ProfileRow = {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  upi_id: string | null;
  created_at: string;
  updated_at: string;
};

type TripRow = {
  id: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  base_currency: CurrencyCode;
  status: TripStatus;
  overall_budget_paise: number | null;
  per_person_budget_paise: number | null;
  created_by: string;
  closed_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
};

type TripMemberRow = {
  id: string;
  trip_id: string;
  user_id: string | null;
  display_name: string;
  email: string | null;
  upi_id: string | null;
  role: MemberRole;
  status: MemberStatus;
  joined_at: string;
  left_at: string | null;
  created_at: string;
  updated_at: string;
};

type TripInvitationRow = {
  id: string;
  trip_id: string;
  code: string;
  created_by: string;
  expires_at: string | null;
  max_uses: number | null;
  use_count: number;
  is_active: boolean;
  created_at: string;
};

type TripStopRow = {
  id: string;
  trip_id: string;
  position: number;
  name: string;
  stop_type: StopType;
  latitude: number | null;
  longitude: number | null;
  planned_arrival: string | null;
  planned_departure: string | null;
  duration_hours: number | null;
  travel_mode_to_next: TravelMode | null;
  notes: string | null;
  suggested_places: string[] | null;
  suggested_food: string[] | null;
  version: number;
  created_at: string;
  updated_at: string;
};

type ExpenseRow = {
  id: string;
  trip_id: string;
  title: string;
  amount_paise: number;
  category: ExpenseCategory;
  expense_date: string;
  paid_by_member_id: string;
  split_type: SplitType;
  is_fixed_advance: boolean;
  description: string | null;
  has_admin_override: boolean;
  override_note: string | null;
  version: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type ExpenseShareRow = {
  id: string;
  expense_id: string;
  trip_id: string;
  member_id: string;
  share_paise: number;
  is_override: boolean;
  created_at: string;
};

type SettlementRow = {
  id: string;
  trip_id: string;
  from_member_id: string;
  to_member_id: string;
  amount_paise: number;
  status: SettlementStatus;
  payment_method: string | null;
  reference_note: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
};

type TripBudgetRow = {
  id: string;
  trip_id: string;
  category: ExpenseCategory;
  limit_paise: number;
  created_at: string;
  updated_at: string;
};

type ActivityLogRow = {
  id: string;
  trip_id: string;
  actor_user_id: string | null;
  actor_name: string;
  action_type: string;
  summary: string;
  metadata: Json;
  created_at: string;
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<ProfileRow, 'id' | 'email' | 'display_name'>;
      trips: Table<
        TripRow,
        'name' | 'origin' | 'destination' | 'start_date' | 'end_date' | 'created_by'
      >;
      trip_members: Table<TripMemberRow, 'trip_id' | 'display_name'>;
      trip_invitations: Table<TripInvitationRow, 'trip_id' | 'code' | 'created_by'>;
      trip_stops: Table<TripStopRow, 'trip_id' | 'position' | 'name'>;
      expenses: Table<
        ExpenseRow,
        | 'trip_id'
        | 'title'
        | 'amount_paise'
        | 'category'
        | 'expense_date'
        | 'paid_by_member_id'
        | 'split_type'
      >;
      expense_shares: Table<
        ExpenseShareRow,
        'expense_id' | 'trip_id' | 'member_id' | 'share_paise'
      >;
      settlements: Table<
        SettlementRow,
        'trip_id' | 'from_member_id' | 'to_member_id' | 'amount_paise'
      >;
      trip_budgets: Table<TripBudgetRow, 'trip_id' | 'category' | 'limit_paise'>;
      activity_logs: Table<
        ActivityLogRow,
        'trip_id' | 'actor_name' | 'action_type' | 'summary'
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      create_trip_with_admin: {
        Args: {
          p_name: string;
          p_origin: string;
          p_destination: string;
          p_start_date: string;
          p_end_date: string;
          p_base_currency?: string;
          p_overall_budget_paise?: number | null;
        };
        Returns: string;
      };
      join_trip_via_code: {
        Args: { p_code: string };
        Returns: string;
      };
      create_expense_with_shares: {
        Args: {
          p_trip_id: string;
          p_title: string;
          p_amount_paise: number;
          p_category: string;
          p_expense_date: string;
          p_paid_by_member_id: string;
          p_split_type: string;
          p_is_fixed_advance: boolean;
          p_description: string | null;
          p_has_admin_override: boolean;
          p_override_note: string | null;
          p_shares: Json;
        };
        Returns: string;
      };
      is_trip_member: {
        Args: { p_trip_id: string };
        Returns: boolean;
      };
      is_trip_admin: {
        Args: { p_trip_id: string };
        Returns: boolean;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
}
