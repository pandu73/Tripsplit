-- TripSplit Migration 0002: Row Level Security, Atomic RPCs, and Realtime Publication

-- Security helper functions
CREATE OR REPLACE FUNCTION public.is_trip_member(p_trip_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trip_members
    WHERE trip_id = p_trip_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_trip_admin(p_trip_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trip_members
    WHERE trip_id = p_trip_id AND user_id = auth.uid() AND role = 'admin'
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES policies
CREATE POLICY "Users can view own profile and co-member profiles"
  ON public.profiles FOR SELECT
  USING (
    id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.trip_members tm1
      JOIN public.trip_members tm2 ON tm1.trip_id = tm2.trip_id
      WHERE tm1.user_id = auth.uid() AND tm2.user_id = profiles.id
    )
  );

CREATE POLICY "Users can update own profile only"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- TRIPS policies
CREATE POLICY "Members can view their trips"
  ON public.trips FOR SELECT
  USING (public.is_trip_member(id));

CREATE POLICY "Authenticated users can create trips"
  ON public.trips FOR INSERT
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "Only trip admins can update trip settings or close trip"
  ON public.trips FOR UPDATE
  USING (public.is_trip_admin(id))
  WITH CHECK (public.is_trip_admin(id));

CREATE POLICY "Only trip admins can delete trips"
  ON public.trips FOR DELETE
  USING (public.is_trip_admin(id));

-- TRIP MEMBERS policies
CREATE POLICY "Members can view co-members"
  ON public.trip_members FOR SELECT
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Only admins can insert/update/remove members directly"
  ON public.trip_members FOR INSERT
  WITH CHECK (public.is_trip_admin(trip_id));

CREATE POLICY "Only admins can update member roles or departure"
  ON public.trip_members FOR UPDATE
  USING (public.is_trip_admin(trip_id))
  WITH CHECK (public.is_trip_admin(trip_id));

CREATE POLICY "Only admins can delete members"
  ON public.trip_members FOR DELETE
  USING (public.is_trip_admin(trip_id));

-- TRIP INVITATIONS policies
CREATE POLICY "Members can view active invitations for their trips"
  ON public.trip_invitations FOR SELECT
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Only admins can create invitations"
  ON public.trip_invitations FOR INSERT
  WITH CHECK (public.is_trip_admin(trip_id) AND created_by = auth.uid());

CREATE POLICY "Only admins can update or revoke invitations"
  ON public.trip_invitations FOR UPDATE
  USING (public.is_trip_admin(trip_id));

-- TRIP STOPS policies
CREATE POLICY "Members can view trip stops"
  ON public.trip_stops FOR SELECT
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Members can insert trip stops"
  ON public.trip_stops FOR INSERT
  WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Members can update trip stops"
  ON public.trip_stops FOR UPDATE
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Members can delete trip stops"
  ON public.trip_stops FOR DELETE
  USING (public.is_trip_member(trip_id));

-- EXPENSES policies
CREATE POLICY "Members can view trip expenses"
  ON public.expenses FOR SELECT
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Members can add expenses (admin required for override)"
  ON public.expenses FOR INSERT
  WITH CHECK (
    public.is_trip_member(trip_id) AND
    (has_admin_override = false OR public.is_trip_admin(trip_id))
  );

CREATE POLICY "Creator or admin can update expenses"
  ON public.expenses FOR UPDATE
  USING (
    public.is_trip_admin(trip_id) OR
    (public.is_trip_member(trip_id) AND created_by = auth.uid())
  );

CREATE POLICY "Creator or admin can delete expenses"
  ON public.expenses FOR DELETE
  USING (
    public.is_trip_admin(trip_id) OR
    (public.is_trip_member(trip_id) AND created_by = auth.uid())
  );

-- EXPENSE SHARES policies
CREATE POLICY "Members can view expense shares"
  ON public.expense_shares FOR SELECT
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Members can insert expense shares"
  ON public.expense_shares FOR INSERT
  WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Admins can update/delete expense shares during audited correction"
  ON public.expense_shares FOR UPDATE
  USING (public.is_trip_admin(trip_id));

CREATE POLICY "Admins can delete expense shares during audited correction"
  ON public.expense_shares FOR DELETE
  USING (public.is_trip_admin(trip_id));

-- SETTLEMENTS policies
CREATE POLICY "Members can view settlements"
  ON public.settlements FOR SELECT
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Members can record settlements"
  ON public.settlements FOR INSERT
  WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Members can confirm settlements"
  ON public.settlements FOR UPDATE
  USING (public.is_trip_member(trip_id));

-- TRIP BUDGETS policies
CREATE POLICY "Members can view trip budgets"
  ON public.trip_budgets FOR SELECT
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Admins can manage trip budgets"
  ON public.trip_budgets FOR ALL
  USING (public.is_trip_admin(trip_id))
  WITH CHECK (public.is_trip_admin(trip_id));

-- ACTIVITY LOGS policies
CREATE POLICY "Members can view activity logs"
  ON public.activity_logs FOR SELECT
  USING (public.is_trip_member(trip_id));

CREATE POLICY "Members can insert activity logs"
  ON public.activity_logs FOR INSERT
  WITH CHECK (public.is_trip_member(trip_id));

-- =====================================================================
-- ATOMIC SERVER-SIDE RPCs
-- =====================================================================

-- 1. Create Trip with Admin + Initial Origin/Destination Stops + Invite Code
CREATE OR REPLACE FUNCTION public.create_trip_with_admin(
  p_name TEXT,
  p_origin TEXT,
  p_destination TEXT,
  p_start_date DATE,
  p_end_date DATE,
  p_base_currency TEXT DEFAULT 'INR',
  p_overall_budget_paise BIGINT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_display_name TEXT;
  v_email TEXT;
  v_trip_id UUID;
  v_code TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT display_name, email INTO v_display_name, v_email
  FROM public.profiles WHERE id = v_user_id;

  IF v_display_name IS NULL THEN
    v_display_name := 'Trip Admin';
  END IF;

  INSERT INTO public.trips (name, origin, destination, start_date, end_date, base_currency, overall_budget_paise, created_by)
  VALUES (p_name, p_origin, p_destination, p_start_date, p_end_date, p_base_currency, p_overall_budget_paise, v_user_id)
  RETURNING id INTO v_trip_id;

  INSERT INTO public.trip_members (trip_id, user_id, display_name, email, role, status, joined_at)
  VALUES (v_trip_id, v_user_id, v_display_name, v_email, 'admin', 'active', p_start_date::timestamptz);

  INSERT INTO public.trip_stops (trip_id, position, name, stop_type, travel_mode_to_next)
  VALUES
    (v_trip_id, 0, p_origin, 'origin', 'train'),
    (v_trip_id, 1, p_destination, 'destination', NULL);

  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  INSERT INTO public.trip_invitations (trip_id, code, created_by)
  VALUES (v_trip_id, v_code, v_user_id);

  INSERT INTO public.activity_logs (trip_id, actor_user_id, actor_name, action_type, summary)
  VALUES (v_trip_id, v_user_id, v_display_name, 'trip_created', v_display_name || ' created "' || p_name || '"');

  RETURN v_trip_id;
END;
$$;

-- 2. Join Trip via Invite Code (records exact joining timestamp)
CREATE OR REPLACE FUNCTION public.join_trip_via_code(p_code TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_invite RECORD;
  v_display_name TEXT;
  v_email TEXT;
  v_existing UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_invite
  FROM public.trip_invitations
  WHERE upper(code) = upper(trim(p_code)) AND is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or revoked invitation code';
  END IF;

  IF v_invite.expires_at IS NOT NULL AND v_invite.expires_at < now() THEN
    RAISE EXCEPTION 'Invitation code has expired';
  END IF;

  IF v_invite.max_uses IS NOT NULL AND v_invite.use_count >= v_invite.max_uses THEN
    RAISE EXCEPTION 'Invitation code has reached its maximum uses';
  END IF;

  SELECT id INTO v_existing
  FROM public.trip_members
  WHERE trip_id = v_invite.trip_id AND user_id = v_user_id;

  IF v_existing IS NOT NULL THEN
    RETURN v_invite.trip_id;
  END IF;

  SELECT display_name, email INTO v_display_name, v_email
  FROM public.profiles WHERE id = v_user_id;

  INSERT INTO public.trip_members (trip_id, user_id, display_name, email, role, status, joined_at)
  VALUES (v_invite.trip_id, v_user_id, COALESCE(v_display_name, 'Member'), v_email, 'member', 'active', now());

  UPDATE public.trip_invitations
  SET use_count = use_count + 1
  WHERE id = v_invite.id;

  INSERT INTO public.activity_logs (trip_id, actor_user_id, actor_name, action_type, summary)
  VALUES (v_invite.trip_id, v_user_id, COALESCE(v_display_name, 'Member'), 'member_joined', COALESCE(v_display_name, 'Member') || ' joined the trip');

  RETURN v_invite.trip_id;
END;
$$;

-- 3. Atomic Expense + Persisted Shares Creation with Sum Validation
CREATE OR REPLACE FUNCTION public.create_expense_with_shares(
  p_trip_id UUID,
  p_title TEXT,
  p_amount_paise BIGINT,
  p_category TEXT,
  p_expense_date TIMESTAMPTZ,
  p_paid_by_member_id UUID,
  p_split_type TEXT,
  p_is_fixed_advance BOOLEAN,
  p_description TEXT,
  p_has_admin_override BOOLEAN,
  p_override_note TEXT,
  p_shares JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_actor_name TEXT;
  v_expense_id UUID;
  v_total_shares BIGINT := 0;
  v_share JSONB;
BEGIN
  IF NOT public.is_trip_member(p_trip_id) THEN
    RAISE EXCEPTION 'Unauthorized: not a member of this trip';
  END IF;

  IF p_has_admin_override AND NOT public.is_trip_admin(p_trip_id) THEN
    RAISE EXCEPTION 'Unauthorized: only Trip Admins can apply participation overrides';
  END IF;

  SELECT COALESCE(SUM((elem->>'share_paise')::BIGINT), 0)
  INTO v_total_shares
  FROM jsonb_array_elements(p_shares) AS elem;

  IF v_total_shares <> p_amount_paise THEN
    RAISE EXCEPTION 'Share sum (%) does not equal expense amount (%)', v_total_shares, p_amount_paise;
  END IF;

  INSERT INTO public.expenses (
    trip_id, title, amount_paise, category, expense_date, paid_by_member_id,
    split_type, is_fixed_advance, description, has_admin_override, override_note, created_by
  )
  VALUES (
    p_trip_id, p_title, p_amount_paise, p_category, p_expense_date, p_paid_by_member_id,
    p_split_type, p_is_fixed_advance, p_description, p_has_admin_override, p_override_note, v_user_id
  )
  RETURNING id INTO v_expense_id;

  FOR v_share IN SELECT * FROM jsonb_array_elements(p_shares) LOOP
    INSERT INTO public.expense_shares (expense_id, trip_id, member_id, share_paise, is_override)
    VALUES (
      v_expense_id,
      p_trip_id,
      (v_share->>'member_id')::UUID,
      (v_share->>'share_paise')::BIGINT,
      COALESCE((v_share->>'is_override')::BOOLEAN, false)
    );
  END LOOP;

  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = v_user_id;
  INSERT INTO public.activity_logs (trip_id, actor_user_id, actor_name, action_type, summary)
  VALUES (
    p_trip_id,
    v_user_id,
    COALESCE(v_actor_name, 'Member'),
    'expense_added',
    COALESCE(v_actor_name, 'Member') || ' added expense "' || p_title || '"'
  );

  RETURN v_expense_id;
END;
$$;

-- Enable Supabase Realtime on collaborative tables
ALTER PUBLICATION supabase_realtime ADD TABLE
  public.trips,
  public.trip_members,
  public.trip_stops,
  public.expenses,
  public.expense_shares,
  public.settlements,
  public.trip_budgets,
  public.activity_logs;
