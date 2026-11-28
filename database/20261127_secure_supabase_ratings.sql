-- Secure rating reads and submissions after
-- 20261127_secure_supabase_profiles_and_loads.sql.
-- Driver rating summaries are shared with active marketplace users; review
-- rows are visible only to their shipper, driver, and trusted administrators.

BEGIN;

LOCK TABLE public.ratings IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  v_missing_columns TEXT;
  v_unexpected_columns TEXT;
  v_load_id_attnum SMALLINT;
BEGIN
  IF to_regclass('public.users') IS NULL
    OR to_regclass('public.loads') IS NULL
    OR to_regclass('public.ratings') IS NULL
  THEN
    RAISE EXCEPTION
      'Cannot secure ratings: public.users, public.loads, and public.ratings must exist.';
  END IF;

  SELECT string_agg(required.column_name, ', ' ORDER BY required.column_name)
  INTO v_missing_columns
  FROM (VALUES
    ('id'),
    ('load_id'),
    ('driver_id'),
    ('shipper_id'),
    ('rating'),
    ('comment'),
    ('created_at')
  ) AS required(column_name)
  WHERE NOT EXISTS (
    SELECT 1
    FROM pg_attribute a
    WHERE a.attrelid = to_regclass('public.ratings')
      AND a.attname = required.column_name
      AND a.attnum > 0
      AND NOT a.attisdropped
  );

  IF v_missing_columns IS NOT NULL THEN
    RAISE EXCEPTION
      'Cannot secure ratings: public.ratings is missing required columns: %.',
      v_missing_columns;
  END IF;

  SELECT string_agg(a.attname, ', ' ORDER BY a.attname)
  INTO v_unexpected_columns
  FROM pg_attribute a
  WHERE a.attrelid = to_regclass('public.ratings')
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND a.attname NOT IN (
      'id', 'load_id', 'driver_id', 'shipper_id', 'rating', 'comment', 'created_at'
    );

  IF v_unexpected_columns IS NOT NULL THEN
    RAISE EXCEPTION
      'Cannot secure ratings: unexpected public.ratings columns exist (%). Review them; contact data must not be exposed through ratings.',
      v_unexpected_columns;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.ratings r
    LEFT JOIN public.loads l ON l.id = r.load_id
    WHERE l.id IS NULL
       OR r.shipper_id IS DISTINCT FROM l.shipper_id
       OR r.driver_id IS DISTINCT FROM l.driver_id
       OR l.status IS DISTINCT FROM 'delivered'
  ) THEN
    RAISE EXCEPTION
      'Cannot secure ratings: existing rows must match the load shipper and driver and belong to delivered loads.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.ratings
    WHERE rating IS NULL OR rating NOT BETWEEN 1 AND 5
  ) THEN
    RAISE EXCEPTION
      'Cannot secure ratings: existing scores must be between 1 and 5.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = to_regclass('public.ratings')
      AND c.conname = 'ratings_score_range_security_check'
      AND c.contype = 'c'
      AND (
        pg_get_constraintdef(c.oid) NOT ILIKE '%rating >= 1%'
        OR pg_get_constraintdef(c.oid) NOT ILIKE '%rating <= 5%'
      )
  ) THEN
    RAISE EXCEPTION
      'Cannot secure ratings: ratings_score_range_security_check exists with an unexpected definition.';
  END IF;

  SELECT a.attnum
  INTO v_load_id_attnum
  FROM pg_attribute a
  WHERE a.attrelid = to_regclass('public.ratings')
    AND a.attname = 'load_id'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF EXISTS (
    SELECT 1
    FROM public.ratings
    GROUP BY load_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot secure ratings: more than one rating exists for a load.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_index i
    WHERE i.indrelid = to_regclass('public.ratings')
      AND i.indisunique
      AND i.indisvalid
      AND i.indislive
      AND i.indnkeyatts = 1
      AND i.indkey[0] = v_load_id_attnum
      AND i.indpred IS NULL
      AND i.indexprs IS NULL
  ) THEN
    EXECUTE
      'CREATE UNIQUE INDEX ratings_load_id_unique ON public.ratings (load_id)';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = to_regclass('public.ratings')
      AND c.contype = 'c'
      AND c.convalidated
      AND pg_get_constraintdef(c.oid) ILIKE '%rating >= 1%'
      AND pg_get_constraintdef(c.oid) ILIKE '%rating <= 5%'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.ratings')
        AND c.conname = 'ratings_score_range_security_check'
        AND c.contype = 'c'
    ) THEN
      ALTER TABLE public.ratings
        ADD CONSTRAINT ratings_score_range_security_check
        CHECK (rating BETWEEN 1 AND 5) NOT VALID;
    END IF;

    ALTER TABLE public.ratings
      VALIDATE CONSTRAINT ratings_score_range_security_check;
  END IF;
END
$$;

ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  v_policy RECORD;
BEGIN
  FOR v_policy IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'ratings'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.ratings', v_policy.policyname);
  END LOOP;
END
$$;

REVOKE ALL ON TABLE public.ratings FROM PUBLIC, anon, authenticated;
REVOKE ALL (
  id, load_id, driver_id, shipper_id, rating, comment, created_at
) ON TABLE public.ratings FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, load_id, driver_id, shipper_id, rating, comment, created_at
) ON TABLE public.ratings TO authenticated;

CREATE POLICY ratings_select_related_or_admin
  ON public.ratings FOR SELECT TO authenticated
  USING (
    COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', FALSE)
    OR EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_user_id = auth.uid()
        AND u.role = 'shipper'
        AND u.approval_status = 'active'
        AND u.id = ratings.shipper_id
    )
    OR EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_user_id = auth.uid()
        AND u.role = 'driver'
        AND u.approval_status = 'active'
        AND u.license_status = 'approved'
        AND u.id = ratings.driver_id
    )
  );

CREATE OR REPLACE FUNCTION public.submit_own_load_rating(
  p_load_id UUID,
  p_rating INTEGER,
  p_comment TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_shipper_id UUID;
  v_driver_id UUID;
  v_rating_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to submit a rating.';
  END IF;

  SELECT u.id
  INTO v_shipper_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'shipper'
    AND u.approval_status = 'active'
  FOR SHARE;

  IF v_shipper_id IS NULL THEN
    RAISE EXCEPTION 'An active authenticated shipper profile is required.';
  END IF;

  IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5.';
  END IF;

  SELECT l.driver_id
  INTO v_driver_id
  FROM public.loads l
  WHERE l.id = p_load_id
    AND l.shipper_id = v_shipper_id
    AND l.status = 'delivered'
    AND l.driver_id IS NOT NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Only the shipper who owns a completed load with an assigned driver can rate it.';
  END IF;

  INSERT INTO public.ratings (load_id, driver_id, shipper_id, rating, comment)
  VALUES (
    p_load_id,
    v_driver_id,
    v_shipper_id,
    p_rating,
    NULLIF(trim(p_comment), '')
  )
  RETURNING id INTO v_rating_id;

  RETURN v_rating_id;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'A rating already exists for this load.'
      USING ERRCODE = '23505';
END
$$;

CREATE OR REPLACE FUNCTION public.get_profile_rating_summaries(
  p_driver_ids UUID[]
)
RETURNS TABLE (
  profile_id UUID,
  average_rating NUMERIC,
  rating_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to view rating summaries.';
  END IF;

  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', FALSE) IS NOT TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_user_id = auth.uid()
        AND (
          (u.role = 'shipper' AND u.approval_status = 'active')
          OR (
            u.role = 'driver'
            AND u.approval_status = 'active'
            AND u.license_status = 'approved'
          )
        )
    )
  THEN
    RAISE EXCEPTION
      'An active authenticated marketplace profile is required to view rating summaries.';
  END IF;

  RETURN QUERY
  SELECT r.driver_id, round(avg(r.rating)::NUMERIC, 1), count(*)::BIGINT
  FROM public.ratings r
  WHERE r.driver_id = ANY(COALESCE(p_driver_ids, ARRAY[]::UUID[]))
  GROUP BY r.driver_id;
END
$$;

REVOKE ALL ON FUNCTION public.submit_own_load_rating(UUID, INTEGER, TEXT)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_profile_rating_summaries(UUID[])
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.submit_own_load_rating(UUID, INTEGER, TEXT)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_profile_rating_summaries(UUID[])
  TO authenticated;

COMMIT;
