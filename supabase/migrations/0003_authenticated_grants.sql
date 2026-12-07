-- Authenticated users need table privileges in addition to the RLS policies.
-- These grants allow PostgREST access; RLS continues to enforce row-level access.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_trip_member(UUID), public.is_trip_admin(UUID)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_trip_with_admin(
  TEXT, TEXT, TEXT, DATE, DATE, TEXT, BIGINT
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_trip_via_code(TEXT)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_expense_with_shares(
  UUID, TEXT, BIGINT, TEXT, TIMESTAMPTZ, UUID, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT, JSONB
) TO authenticated;
