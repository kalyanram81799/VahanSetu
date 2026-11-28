-- Secure Supabase profiles and loads.
-- Apply after the existing Supabase schema and load/recruitment migrations.
-- This migration does not run automatically and must be reviewed before use.

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS auth_user_id UUID,
  ADD COLUMN IF NOT EXISTS current_lat NUMERIC,
  ADD COLUMN IF NOT EXISTS current_lng NUMERIC,
  ADD COLUMN IF NOT EXISTS last_location_update TIMESTAMPTZ;

ALTER TABLE public.users
  ALTER COLUMN approval_status SET DEFAULT 'pending_review';

-- All existing accounts are already mapped to Supabase Auth. Drop the legacy
-- credential column without CASCADE so unexpected dependencies stop migration.
ALTER TABLE public.users DROP COLUMN IF EXISTS password;

DO $$
DECLARE
  v_invalid_count BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.users WHERE auth_user_id IS NULL) THEN
    RAISE EXCEPTION 'Cannot secure profiles: one or more users lack auth_user_id.';
  END IF;

  SELECT COUNT(*)
  INTO v_invalid_count
  FROM public.users
  WHERE CASE
    WHEN length(regexp_replace(phone, '[^0-9]', '', 'g')) = 12
      AND left(regexp_replace(phone, '[^0-9]', '', 'g'), 2) = '91'
    THEN substring(regexp_replace(phone, '[^0-9]', '', 'g') FROM 3)
    ELSE regexp_replace(phone, '[^0-9]', '', 'g')
  END !~ '^[0-9]{10}$';

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Cannot secure profiles: % phone numbers are not valid normalized 10-digit numbers.',
      v_invalid_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.users
    GROUP BY CASE
      WHEN length(regexp_replace(phone, '[^0-9]', '', 'g')) = 12
        AND left(regexp_replace(phone, '[^0-9]', '', 'g'), 2) = '91'
      THEN substring(regexp_replace(phone, '[^0-9]', '', 'g') FROM 3)
      ELSE regexp_replace(phone, '[^0-9]', '', 'g')
    END
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot secure profiles: duplicate normalized phone numbers exist.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.users
    GROUP BY auth_user_id HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot secure profiles: an Auth account is linked to multiple profiles.';
  END IF;
END
$$;

UPDATE public.users
SET phone = CASE
  WHEN length(regexp_replace(phone, '[^0-9]', '', 'g')) = 12
    AND left(regexp_replace(phone, '[^0-9]', '', 'g'), 2) = '91'
  THEN substring(regexp_replace(phone, '[^0-9]', '', 'g') FROM 3)
  ELSE regexp_replace(phone, '[^0-9]', '', 'g')
END;

ALTER TABLE public.users ALTER COLUMN auth_user_id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_auth_user_id_unique
  ON public.users (auth_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS users_normalized_phone_unique
  ON public.users (
    (
      CASE
        WHEN length(regexp_replace(phone, '[^0-9]', '', 'g')) = 12
          AND left(regexp_replace(phone, '[^0-9]', '', 'g'), 2) = '91'
        THEN substring(regexp_replace(phone, '[^0-9]', '', 'g') FROM 3)
        ELSE regexp_replace(phone, '[^0-9]', '', 'g')
      END
    )
  );

DO $$
DECLARE
  v_auth_user_attnum SMALLINT;
  v_auth_id_attnum SMALLINT;
  v_auth_fk RECORD;
BEGIN
  SELECT attnum INTO v_auth_user_attnum
  FROM pg_attribute
  WHERE attrelid = 'public.users'::regclass
    AND attname = 'auth_user_id'
    AND NOT attisdropped;
  SELECT attnum INTO v_auth_id_attnum
  FROM pg_attribute
  WHERE attrelid = 'auth.users'::regclass
    AND attname = 'id'
    AND NOT attisdropped;

  IF v_auth_user_attnum IS NULL OR v_auth_id_attnum IS NULL THEN
    RAISE EXCEPTION 'Cannot secure profiles: Auth link columns are missing.';
  END IF;

  FOR v_auth_fk IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.contype = 'f'
      AND c.conrelid = 'public.users'::regclass
      AND c.confrelid = 'auth.users'::regclass
      AND c.conkey = ARRAY[v_auth_user_attnum]::SMALLINT[]
      AND c.confkey = ARRAY[v_auth_id_attnum]::SMALLINT[]
      AND c.confdeltype <> 'c'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.users DROP CONSTRAINT %I',
      v_auth_fk.conname
    );
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.contype = 'f'
      AND c.conrelid = 'public.users'::regclass
      AND c.confrelid = 'auth.users'::regclass
      AND c.conkey = ARRAY[v_auth_user_attnum]::SMALLINT[]
      AND c.confkey = ARRAY[v_auth_id_attnum]::SMALLINT[]
      AND c.confdeltype = 'c'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_auth_user_id_fkey
      FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.contype = 'f'
      AND c.conrelid = 'public.loads'::regclass
      AND c.confrelid = 'public.users'::regclass
      AND c.conkey = ARRAY[
        (SELECT a.attnum FROM pg_attribute a
         WHERE a.attrelid = 'public.loads'::regclass AND a.attname = 'shipper_id')
      ]::SMALLINT[]
      AND c.confkey = ARRAY[
        (SELECT a.attnum FROM pg_attribute a
         WHERE a.attrelid = 'public.users'::regclass AND a.attname = 'id')
      ]::SMALLINT[]
  ) THEN
    RAISE EXCEPTION 'Cannot secure loads: shipper_id must reference public.users(id).';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.contype = 'f'
      AND c.conrelid = 'public.loads'::regclass
      AND c.confrelid = 'public.users'::regclass
      AND c.conkey = ARRAY[
        (SELECT a.attnum FROM pg_attribute a
         WHERE a.attrelid = 'public.loads'::regclass AND a.attname = 'driver_id')
      ]::SMALLINT[]
      AND c.confkey = ARRAY[
        (SELECT a.attnum FROM pg_attribute a
         WHERE a.attrelid = 'public.users'::regclass AND a.attname = 'id')
      ]::SMALLINT[]
  ) THEN
    RAISE EXCEPTION 'Cannot secure loads: driver_id must reference public.users(id).';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.loads
    WHERE status NOT IN ('available', 'assigned', 'in_transit', 'delivered')
  ) THEN
    RAISE EXCEPTION 'Cannot secure loads: unsupported load statuses exist.';
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.loads'::regclass
      AND conname = 'loads_status_security_check'
  ) THEN
    ALTER TABLE public.loads
      ADD CONSTRAINT loads_status_security_check
      CHECK (status IN ('available', 'assigned', 'in_transit', 'delivered'))
      NOT VALID;
  END IF;
  ALTER TABLE public.loads VALIDATE CONSTRAINT loads_status_security_check;
END
$$;

CREATE TABLE IF NOT EXISTS public.driver_recruitments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipper_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  load_id UUID NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.driver_recruitments
    GROUP BY load_id, driver_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot secure recruitment workflow: duplicate load/driver invitations exist.';
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS driver_recruitments_load_driver_unique
  ON public.driver_recruitments (load_id, driver_id);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_recruitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  v_policy RECORD;
BEGIN
  FOR v_policy IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('users', 'loads', 'driver_recruitments', 'audit_logs')
  LOOP
    EXECUTE format(
      'DROP POLICY %I ON %I.%I',
      v_policy.policyname,
      v_policy.schemaname,
      v_policy.tablename
    );
  END LOOP;
END
$$;

REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.loads FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.driver_recruitments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id, auth_user_id, role, full_name, phone, created_at, approval_status,
  license_status, license_submitted, license_submitted_at, preferred_language,
  admin_message, current_lat, current_lng, last_location_update, truck_type,
  truck_capacity, experience_years, license_number, truck_number,
  preferred_routes, preferred_locations, company_name, gst_number, cargo_types,
  business_address
) ON TABLE public.users TO authenticated;

GRANT SELECT (
  id, shipper_id, driver_id, pickup_lat, pickup_lng, pickup_city, drop_lat,
  drop_lng, drop_city, status, price, cargo_type, cargo_weight,
  required_vehicle_type, created_at
) ON TABLE public.loads TO authenticated;

GRANT SELECT ON TABLE public.driver_recruitments TO authenticated;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;

CREATE POLICY users_select_self_or_admin
  ON public.users FOR SELECT TO authenticated
  USING (
    auth.uid() = auth_user_id
    OR COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', FALSE)
  );

CREATE POLICY users_update_self_row
  ON public.users FOR UPDATE TO authenticated
  USING (auth.uid() = auth_user_id)
  WITH CHECK (auth.uid() = auth_user_id);

CREATE POLICY loads_select_authorized
  ON public.loads FOR SELECT TO authenticated
  USING (
    COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', FALSE)
    OR EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_user_id = auth.uid()
        AND u.role = 'shipper'
        AND u.approval_status = 'active'
        AND u.id = loads.shipper_id
    )
    OR EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_user_id = auth.uid()
        AND u.role = 'driver'
        AND u.approval_status = 'active'
        AND u.license_status = 'approved'
        AND (
          (loads.status = 'available' AND loads.driver_id IS NULL)
          OR loads.driver_id = u.id
        )
    )
  );

CREATE POLICY recruitments_select_participants_or_admin
  ON public.driver_recruitments FOR SELECT TO authenticated
  USING (
    COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', FALSE)
    OR EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.auth_user_id = auth.uid()
        AND (
          (u.role = 'shipper' AND u.id = driver_recruitments.shipper_id)
          OR (u.role = 'driver' AND u.id = driver_recruitments.driver_id)
        )
    )
  );

CREATE POLICY audit_logs_select_admin
  ON public.audit_logs FOR SELECT TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', FALSE));

CREATE OR REPLACE FUNCTION public.create_own_user_profile(
  p_role TEXT,
  p_full_name TEXT,
  p_phone TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_auth_user_id UUID := auth.uid();
  v_profile_id UUID;
BEGIN
  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to create a profile.';
  END IF;
  IF p_role IS NULL OR p_role NOT IN ('driver', 'shipper') THEN
    RAISE EXCEPTION 'Public profile registration is limited to drivers and shippers.';
  END IF;
  IF length(trim(COALESCE(p_full_name, ''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Enter a name between 1 and 120 characters.';
  END IF;
  IF COALESCE(p_phone, '') !~ '^[0-9]{10}$' THEN
    RAISE EXCEPTION 'Phone number must contain exactly 10 digits.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users au
    WHERE au.id = v_auth_user_id
      AND lower(au.email) = lower(p_phone || '@phone-auth.invalid')
  ) THEN
    RAISE EXCEPTION 'Profile phone must match the authenticated login phone.';
  END IF;

  INSERT INTO public.users (
    auth_user_id, role, full_name, phone, approval_status, license_status
  )
  VALUES (
    v_auth_user_id,
    p_role,
    trim(p_full_name),
    p_phone,
    'pending_review',
    CASE WHEN p_role = 'driver' THEN 'pending' ELSE NULL END
  )
  RETURNING id INTO v_profile_id;

  RETURN v_profile_id;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'A profile already exists for this phone number or Auth account.'
      USING ERRCODE = '23505';
END
$$;

CREATE OR REPLACE FUNCTION public.update_own_user_profile(p_profile JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_profile public.users%ROWTYPE;
  v_key TEXT;
  v_phone TEXT;
  v_license_number TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to update a profile.';
  END IF;
  IF p_profile IS NULL OR jsonb_typeof(p_profile) <> 'object' OR p_profile = '{}'::JSONB THEN
    RAISE EXCEPTION 'Profile changes are required.';
  END IF;

  FOR v_key IN SELECT jsonb_object_keys(p_profile)
  LOOP
    IF v_key NOT IN (
      'full_name', 'phone', 'truck_type', 'truck_capacity', 'truck_number',
      'license_number', 'experience_years', 'preferred_routes', 'company_name',
      'gst_number', 'cargo_types', 'business_address'
    ) THEN
      RAISE EXCEPTION 'Profile field "%" cannot be changed by this operation.', v_key;
    END IF;
  END LOOP;

  SELECT * INTO v_profile
  FROM public.users
  WHERE auth_user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No profile is linked to the authenticated account.';
  END IF;

  IF v_profile.role = 'driver'
    AND (p_profile ?| ARRAY['company_name', 'gst_number', 'cargo_types', 'business_address'])
  THEN
    RAISE EXCEPTION 'Driver profiles cannot change shipper-only fields.';
  END IF;
  IF v_profile.role = 'shipper'
    AND (p_profile ?| ARRAY[
      'truck_type', 'truck_capacity', 'truck_number', 'license_number',
      'experience_years', 'preferred_routes'
    ])
  THEN
    RAISE EXCEPTION 'Shipper profiles cannot change driver-only fields.';
  END IF;

  v_phone := COALESCE(p_profile ->> 'phone', v_profile.phone);
  IF COALESCE(v_phone, '') !~ '^[0-9]{10}$' THEN
    RAISE EXCEPTION 'Phone number must contain exactly 10 digits.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users au
    WHERE au.id = auth.uid()
      AND lower(au.email) = lower(v_phone || '@phone-auth.invalid')
  ) THEN
    RAISE EXCEPTION 'Profile phone must match the authenticated login phone.';
  END IF;
  IF length(trim(COALESCE(p_profile ->> 'full_name', v_profile.full_name))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Enter a name between 1 and 120 characters.';
  END IF;

  UPDATE public.users
  SET full_name = trim(COALESCE(p_profile ->> 'full_name', v_profile.full_name)),
      phone = v_phone,
      truck_type = CASE WHEN v_profile.role = 'driver'
        THEN COALESCE(p_profile ->> 'truck_type', v_profile.truck_type) ELSE v_profile.truck_type END,
      truck_capacity = CASE WHEN v_profile.role = 'driver'
        THEN COALESCE(p_profile ->> 'truck_capacity', v_profile.truck_capacity) ELSE v_profile.truck_capacity END,
      truck_number = CASE WHEN v_profile.role = 'driver'
        THEN COALESCE(p_profile ->> 'truck_number', v_profile.truck_number) ELSE v_profile.truck_number END,
      license_number = CASE WHEN v_profile.role = 'driver'
        THEN COALESCE(p_profile ->> 'license_number', v_profile.license_number) ELSE v_profile.license_number END,
      experience_years = CASE WHEN v_profile.role = 'driver'
        THEN COALESCE(p_profile ->> 'experience_years', v_profile.experience_years) ELSE v_profile.experience_years END,
      preferred_routes = CASE WHEN v_profile.role = 'driver'
        THEN COALESCE(p_profile ->> 'preferred_routes', v_profile.preferred_routes) ELSE v_profile.preferred_routes END,
      company_name = CASE WHEN v_profile.role = 'shipper'
        THEN COALESCE(p_profile ->> 'company_name', v_profile.company_name) ELSE v_profile.company_name END,
      gst_number = CASE WHEN v_profile.role = 'shipper'
        THEN COALESCE(p_profile ->> 'gst_number', v_profile.gst_number) ELSE v_profile.gst_number END,
      cargo_types = CASE WHEN v_profile.role = 'shipper'
        THEN COALESCE(p_profile ->> 'cargo_types', v_profile.cargo_types) ELSE v_profile.cargo_types END,
      business_address = CASE WHEN v_profile.role = 'shipper'
        THEN COALESCE(p_profile ->> 'business_address', v_profile.business_address) ELSE v_profile.business_address END,
      license_status = CASE
        WHEN v_profile.role = 'driver'
          AND p_profile ? 'license_number'
          AND p_profile ->> 'license_number' IS DISTINCT FROM v_profile.license_number
        THEN 'pending'
        ELSE v_profile.license_status
      END,
      license_submitted = CASE
        WHEN v_profile.role = 'driver'
          AND p_profile ? 'license_number'
          AND p_profile ->> 'license_number' IS DISTINCT FROM v_profile.license_number
        THEN TRUE
        ELSE v_profile.license_submitted
      END,
      license_submitted_at = CASE
        WHEN v_profile.role = 'driver'
          AND p_profile ? 'license_number'
          AND p_profile ->> 'license_number' IS DISTINCT FROM v_profile.license_number
        THEN now()
        ELSE v_profile.license_submitted_at
      END,
      approval_status = CASE
        WHEN v_profile.role = 'driver'
          AND p_profile ? 'license_number'
          AND p_profile ->> 'license_number' IS DISTINCT FROM v_profile.license_number
        THEN 'pending_review'
        ELSE v_profile.approval_status
      END
  WHERE id = v_profile.id;

  RETURN v_profile.id;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'A profile already exists for this phone number.'
      USING ERRCODE = '23505';
END
$$;

CREATE OR REPLACE FUNCTION public.submit_own_driver_profile(
  p_truck_type TEXT,
  p_truck_capacity TEXT,
  p_truck_number TEXT,
  p_license_number TEXT,
  p_experience_years TEXT,
  p_preferred_routes TEXT,
  p_preferred_locations TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_profile public.users%ROWTYPE;
BEGIN
  SELECT * INTO v_profile
  FROM public.users
  WHERE auth_user_id = auth.uid()
  FOR UPDATE;

  IF auth.uid() IS NULL OR NOT FOUND OR v_profile.role <> 'driver' THEN
    RAISE EXCEPTION 'An authenticated driver profile is required.';
  END IF;
  IF length(trim(COALESCE(p_truck_type, ''))) = 0
    OR length(trim(COALESCE(p_truck_capacity, ''))) = 0
    OR length(trim(COALESCE(p_truck_number, ''))) = 0
    OR length(trim(COALESCE(p_experience_years, ''))) = 0
  THEN
    RAISE EXCEPTION 'Complete all required driver profile fields.';
  END IF;
  IF upper(trim(COALESCE(p_license_number, ''))) !~ '^[A-Z]{2}-[0-9]{2}-[A-Z0-9]{6,7}$' THEN
    RAISE EXCEPTION 'The driving licence number format is invalid.';
  END IF;

  UPDATE public.users
  SET truck_type = trim(p_truck_type),
      truck_capacity = trim(p_truck_capacity),
      truck_number = upper(trim(p_truck_number)),
      license_number = upper(trim(p_license_number)),
      experience_years = trim(p_experience_years),
      preferred_routes = COALESCE(p_preferred_routes, ''),
      preferred_locations = COALESCE(p_preferred_locations, '[]'),
      license_status = 'pending',
      license_submitted = TRUE,
      license_submitted_at = now(),
      approval_status = 'pending_review'
  WHERE id = v_profile.id;

  INSERT INTO public.audit_logs (
    admin_id, admin_name, action, target_user_id, target_user_name, details
  )
  VALUES (
    'system', 'System', 'license_submitted', v_profile.id::TEXT,
    v_profile.full_name,
    'Driver submitted a licence for approval.'
  );

  RETURN v_profile.id;
END
$$;

CREATE OR REPLACE FUNCTION public.submit_own_shipper_profile(
  p_company_name TEXT,
  p_gst_number TEXT,
  p_cargo_types TEXT,
  p_business_address TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_profile public.users%ROWTYPE;
BEGIN
  SELECT * INTO v_profile
  FROM public.users
  WHERE auth_user_id = auth.uid()
  FOR UPDATE;

  IF auth.uid() IS NULL OR NOT FOUND OR v_profile.role <> 'shipper' THEN
    RAISE EXCEPTION 'An authenticated shipper profile is required.';
  END IF;
  IF length(trim(COALESCE(p_company_name, ''))) = 0
    OR length(trim(COALESCE(p_cargo_types, ''))) = 0
    OR length(trim(COALESCE(p_business_address, ''))) = 0
  THEN
    RAISE EXCEPTION 'Complete all required shipper profile fields.';
  END IF;

  UPDATE public.users
  SET company_name = trim(p_company_name),
      gst_number = upper(trim(COALESCE(p_gst_number, ''))),
      cargo_types = trim(p_cargo_types),
      business_address = trim(p_business_address),
      approval_status = 'pending_review'
  WHERE id = v_profile.id;

  INSERT INTO public.audit_logs (
    admin_id, admin_name, action, target_user_id, target_user_name, details
  )
  VALUES (
    'system', 'System', 'shipper_registered', v_profile.id::TEXT,
    v_profile.full_name,
    'Shipper submitted company details for approval.'
  );

  RETURN v_profile.id;
END
$$;

CREATE OR REPLACE FUNCTION public.update_own_driver_location(
  p_lat NUMERIC,
  p_lng NUMERIC
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_profile_id UUID;
BEGIN
  IF auth.uid() IS NULL OR p_lat IS NULL OR p_lng IS NULL
    OR p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180
  THEN
    RAISE EXCEPTION 'Authentication and valid coordinates are required.';
  END IF;

  UPDATE public.users
  SET current_lat = p_lat, current_lng = p_lng, last_location_update = now()
  WHERE auth_user_id = auth.uid()
    AND role = 'driver'
    AND approval_status = 'active'
    AND license_status = 'approved'
  RETURNING id INTO v_profile_id;

  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'An active authenticated driver profile is required.';
  END IF;
  RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.list_active_driver_candidates()
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  truck_type TEXT,
  truck_capacity TEXT,
  preferred_locations TEXT,
  availability_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.auth_user_id = auth.uid()
      AND u.role = 'shipper'
      AND u.approval_status = 'active'
  ) THEN
    RAISE EXCEPTION 'An active authenticated shipper profile is required.';
  END IF;

  RETURN QUERY
  SELECT u.id, u.full_name, u.truck_type, u.truck_capacity,
         u.preferred_locations,
         CASE WHEN u.last_location_update >= now() - interval '5 minutes'
           THEN 'online' ELSE 'offline' END
  FROM public.users u
  WHERE u.role = 'driver'
    AND u.approval_status = 'active'
    AND u.license_status = 'approved';
END
$$;

CREATE OR REPLACE FUNCTION public.get_assigned_driver_profiles(p_driver_ids UUID[])
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  phone TEXT,
  truck_type TEXT,
  truck_capacity TEXT,
  truck_number TEXT,
  current_lat NUMERIC,
  current_lng NUMERIC,
  last_location_update TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_shipper_id UUID;
BEGIN
  SELECT u.id INTO v_shipper_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'shipper'
    AND u.approval_status = 'active';

  IF v_shipper_id IS NULL THEN
    RAISE EXCEPTION 'An active authenticated shipper profile is required.';
  END IF;

  RETURN QUERY
  SELECT d.id, d.full_name, d.phone, d.truck_type, d.truck_capacity,
         d.truck_number,
         CASE WHEN EXISTS (
           SELECT 1 FROM public.loads live_load
           WHERE live_load.shipper_id = v_shipper_id
             AND live_load.driver_id = d.id
             AND live_load.status IN ('assigned', 'in_transit')
         ) THEN d.current_lat ELSE NULL END,
         CASE WHEN EXISTS (
           SELECT 1 FROM public.loads live_load
           WHERE live_load.shipper_id = v_shipper_id
             AND live_load.driver_id = d.id
             AND live_load.status IN ('assigned', 'in_transit')
         ) THEN d.current_lng ELSE NULL END,
         CASE WHEN EXISTS (
           SELECT 1 FROM public.loads live_load
           WHERE live_load.shipper_id = v_shipper_id
             AND live_load.driver_id = d.id
             AND live_load.status IN ('assigned', 'in_transit')
         ) THEN d.last_location_update ELSE NULL END
  FROM public.users d
  WHERE d.id = ANY(COALESCE(p_driver_ids, ARRAY[]::UUID[]))
    AND d.role = 'driver'
    AND EXISTS (
      SELECT 1 FROM public.loads l
      WHERE l.shipper_id = v_shipper_id
        AND l.driver_id = d.id
        AND l.status IN ('assigned', 'in_transit', 'delivered')
    );
END
$$;

CREATE OR REPLACE FUNCTION public.get_marketplace_shipper_profiles(p_shipper_ids UUID[])
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  company_name TEXT,
  phone TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_driver_id UUID;
BEGIN
  SELECT u.id INTO v_driver_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'driver'
    AND u.approval_status = 'active'
    AND u.license_status = 'approved';

  IF v_driver_id IS NULL THEN
    RAISE EXCEPTION 'An active authenticated driver profile is required.';
  END IF;

  RETURN QUERY
  SELECT s.id, s.full_name, s.company_name,
         CASE WHEN EXISTS (
           SELECT 1 FROM public.loads assigned_load
           WHERE assigned_load.shipper_id = s.id
             AND assigned_load.driver_id = v_driver_id
         ) THEN s.phone ELSE NULL END
  FROM public.users s
  WHERE s.id = ANY(COALESCE(p_shipper_ids, ARRAY[]::UUID[]))
    AND s.role = 'shipper'
    AND EXISTS (
      SELECT 1 FROM public.loads visible_load
      WHERE visible_load.shipper_id = s.id
        AND (
          (visible_load.status = 'available' AND visible_load.driver_id IS NULL)
          OR visible_load.driver_id = v_driver_id
        )
    );
END
$$;

CREATE OR REPLACE FUNCTION public.get_assigned_shipper_profile(p_shipper_id UUID)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  company_name TEXT,
  phone TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_driver_id UUID;
BEGIN
  SELECT u.id INTO v_driver_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'driver'
    AND u.approval_status = 'active'
    AND u.license_status = 'approved';

  IF v_driver_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.loads l
    WHERE l.shipper_id = p_shipper_id
      AND l.driver_id = v_driver_id
      AND l.status IN ('assigned', 'in_transit', 'delivered')
  ) THEN
    RAISE EXCEPTION 'No assigned load grants access to this shipper profile.';
  END IF;

  RETURN QUERY
  SELECT s.id, s.full_name, s.company_name, s.phone
  FROM public.users s
  WHERE s.id = p_shipper_id AND s.role = 'shipper';
END
$$;

CREATE OR REPLACE FUNCTION public.get_load_customer_contact(p_load_id UUID)
RETURNS TABLE (customer_name TEXT, customer_phone TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_profile_id UUID;
  v_role TEXT;
BEGIN
  SELECT u.id, u.role INTO v_profile_id, v_role
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.approval_status = 'active'
    AND (
      u.role = 'shipper'
      OR (u.role = 'driver' AND u.license_status = 'approved')
    );

  IF auth.uid() IS NULL OR v_profile_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.loads l
    WHERE l.id = p_load_id
      AND (
        (v_role = 'shipper' AND l.shipper_id = v_profile_id)
        OR (v_role = 'driver' AND l.driver_id = v_profile_id)
      )
  ) THEN
    RAISE EXCEPTION 'This account is not authorized to view these contact details.';
  END IF;

  RETURN QUERY
  SELECT l.customer_name, l.customer_phone
  FROM public.loads l
  WHERE l.id = p_load_id;
END
$$;

CREATE OR REPLACE FUNCTION public.create_own_load(
  p_pickup_lat NUMERIC,
  p_pickup_lng NUMERIC,
  p_drop_lat NUMERIC,
  p_drop_lng NUMERIC,
  p_price NUMERIC,
  p_cargo_weight NUMERIC,
  p_pickup_city TEXT,
  p_drop_city TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_shipper_id UUID;
  v_load_id UUID;
BEGIN
  SELECT u.id INTO v_shipper_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'shipper'
    AND u.approval_status = 'active';

  IF auth.uid() IS NULL OR v_shipper_id IS NULL THEN
    RAISE EXCEPTION 'An active authenticated shipper profile is required.';
  END IF;
  IF p_pickup_lat IS NULL OR p_pickup_lng IS NULL
    OR p_drop_lat IS NULL OR p_drop_lng IS NULL
    OR p_pickup_lat NOT BETWEEN -90 AND 90 OR p_drop_lat NOT BETWEEN -90 AND 90
    OR p_pickup_lng NOT BETWEEN -180 AND 180 OR p_drop_lng NOT BETWEEN -180 AND 180
  THEN
    RAISE EXCEPTION 'Pickup and drop coordinates are invalid.';
  END IF;
  IF p_price IS NULL OR p_price < 0 OR p_cargo_weight IS NULL OR p_cargo_weight < 0 THEN
    RAISE EXCEPTION 'Price and cargo weight must be non-negative values.';
  END IF;

  INSERT INTO public.loads (
    shipper_id, pickup_lat, pickup_lng, pickup_city, drop_lat, drop_lng,
    drop_city, price, cargo_weight, status, driver_id
  )
  VALUES (
    v_shipper_id, p_pickup_lat, p_pickup_lng, NULLIF(trim(p_pickup_city), ''),
    p_drop_lat, p_drop_lng, NULLIF(trim(p_drop_city), ''),
    p_price, p_cargo_weight, 'available', NULL
  )
  RETURNING id INTO v_load_id;

  RETURN v_load_id;
END
$$;

CREATE OR REPLACE FUNCTION public.invite_driver_to_load(
  p_load_id UUID,
  p_driver_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_shipper_id UUID;
  v_load_id UUID;
  v_recruitment_id UUID;
BEGIN
  SELECT u.id INTO v_shipper_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'shipper'
    AND u.approval_status = 'active';

  IF v_shipper_id IS NULL THEN
    RAISE EXCEPTION 'An active authenticated shipper profile is required.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.users d
    WHERE d.id = p_driver_id
      AND d.role = 'driver'
      AND d.approval_status = 'active'
      AND d.license_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Only an approved active driver can be invited.';
  END IF;
  SELECT l.id INTO v_load_id
  FROM public.loads l
  WHERE l.id = p_load_id
    AND l.shipper_id = v_shipper_id
    AND l.status = 'available'
    AND l.driver_id IS NULL
  FOR UPDATE;
  IF v_load_id IS NULL THEN
    RAISE EXCEPTION 'Only an available, unassigned load owned by this shipper can be assigned.';
  END IF;

  INSERT INTO public.driver_recruitments (shipper_id, driver_id, load_id, status)
  VALUES (v_shipper_id, p_driver_id, p_load_id, 'pending')
  ON CONFLICT (load_id, driver_id)
  DO UPDATE SET status = 'pending', created_at = now()
  WHERE public.driver_recruitments.status = 'rejected'
  RETURNING id INTO v_recruitment_id;

  IF v_recruitment_id IS NULL THEN
    RAISE EXCEPTION 'This driver already has a pending or accepted invitation for the selected load.';
  END IF;
  RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.accept_available_load(p_load_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_driver_id UUID;
  v_updated_id UUID;
BEGIN
  SELECT u.id INTO v_driver_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'driver'
    AND u.approval_status = 'active'
    AND u.license_status = 'approved';

  IF v_driver_id IS NULL THEN
    RAISE EXCEPTION 'An active, license-approved driver profile is required.';
  END IF;

  UPDATE public.loads l
  SET driver_id = v_driver_id, status = 'assigned'
  WHERE l.id = p_load_id
    AND l.status = 'available'
    AND l.driver_id IS NULL
  RETURNING l.id INTO v_updated_id;

  IF v_updated_id IS NULL THEN
    RAISE EXCEPTION 'This load is no longer available for acceptance.';
  END IF;

  UPDATE public.driver_recruitments
  SET status = CASE WHEN driver_id = v_driver_id THEN 'accepted' ELSE 'rejected' END
  WHERE load_id = p_load_id
    AND status = 'pending';

  RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.start_own_load(p_load_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_driver_id UUID;
BEGIN
  SELECT u.id INTO v_driver_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'driver'
    AND u.approval_status = 'active'
    AND u.license_status = 'approved';
  IF v_driver_id IS NULL THEN
    RAISE EXCEPTION 'An active, license-approved driver profile is required.';
  END IF;

  UPDATE public.loads
  SET status = 'in_transit'
  WHERE id = p_load_id AND driver_id = v_driver_id AND status = 'assigned';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only an assigned load can be started.';
  END IF;
  RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.deliver_own_load(p_load_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_driver_id UUID;
BEGIN
  SELECT u.id INTO v_driver_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'driver'
    AND u.approval_status = 'active'
    AND u.license_status = 'approved';
  IF v_driver_id IS NULL THEN
    RAISE EXCEPTION 'An active, license-approved driver profile is required.';
  END IF;

  UPDATE public.loads
  SET status = 'delivered'
  WHERE id = p_load_id AND driver_id = v_driver_id AND status = 'in_transit';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only an in-transit load assigned to this driver can be delivered.';
  END IF;
  RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.shipper_mark_own_load_delivered(p_load_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_shipper_id UUID;
BEGIN
  SELECT u.id INTO v_shipper_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'shipper'
    AND u.approval_status = 'active';
  IF v_shipper_id IS NULL THEN
    RAISE EXCEPTION 'An active authenticated shipper profile is required.';
  END IF;

  UPDATE public.loads
  SET status = 'delivered'
  WHERE id = p_load_id AND shipper_id = v_shipper_id AND status = 'in_transit';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only an in-transit load owned by this shipper can be delivered.';
  END IF;
  RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.release_own_assigned_load(p_load_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_driver_id UUID;
BEGIN
  SELECT u.id INTO v_driver_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'driver'
    AND u.approval_status = 'active'
    AND u.license_status = 'approved';
  IF v_driver_id IS NULL THEN
    RAISE EXCEPTION 'An active, license-approved driver profile is required.';
  END IF;

  UPDATE public.loads
  SET driver_id = NULL, status = 'available'
  WHERE id = p_load_id AND driver_id = v_driver_id AND status = 'assigned';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only an assigned load can be released.';
  END IF;

  UPDATE public.driver_recruitments
  SET status = 'rejected'
  WHERE load_id = p_load_id
    AND driver_id = v_driver_id
    AND status IN ('pending', 'accepted');
  RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.cancel_own_available_load(p_load_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_shipper_id UUID;
BEGIN
  SELECT u.id INTO v_shipper_id
  FROM public.users u
  WHERE u.auth_user_id = auth.uid()
    AND u.role = 'shipper'
    AND u.approval_status = 'active';
  IF v_shipper_id IS NULL THEN
    RAISE EXCEPTION 'An active authenticated shipper profile is required.';
  END IF;

  DELETE FROM public.loads
  WHERE id = p_load_id
    AND shipper_id = v_shipper_id
    AND status = 'available'
    AND driver_id IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only an available, unassigned load owned by this shipper can be cancelled.';
  END IF;
  RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_approval(
  p_user_id UUID,
  p_status TEXT,
  p_admin_message TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_target public.users%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL
    OR COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', FALSE) IS NOT TRUE
  THEN
    RAISE EXCEPTION 'Trusted administrator authorization is required.';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('active', 'rejected', 'disabled') THEN
    RAISE EXCEPTION 'The requested approval status is not permitted.';
  END IF;
  IF length(COALESCE(p_admin_message, '')) > 1000 THEN
    RAISE EXCEPTION 'Admin message cannot exceed 1000 characters.';
  END IF;

  SELECT * INTO v_target FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_target.role = 'admin' THEN
    RAISE EXCEPTION 'The target profile does not exist or cannot be changed.';
  END IF;
  IF p_status = 'active' AND v_target.role = 'driver'
    AND (NOT COALESCE(v_target.license_submitted, FALSE)
      OR COALESCE(v_target.license_number, '') = '')
  THEN
    RAISE EXCEPTION 'A submitted driver licence must be reviewed before approval.';
  END IF;

  UPDATE public.users
  SET approval_status = p_status,
      admin_message = CASE
        WHEN p_admin_message IS NULL THEN admin_message
        ELSE NULLIF(trim(p_admin_message), '')
      END,
      license_status = CASE
        WHEN role <> 'driver' THEN license_status
        WHEN p_status = 'active' THEN 'approved'
        WHEN p_status = 'rejected' THEN 'rejected'
        ELSE license_status
      END
  WHERE id = p_user_id;

  INSERT INTO public.audit_logs (
    admin_id, admin_name, action, target_user_id, target_user_name, details
  )
  VALUES (
    auth.uid()::TEXT, 'Administrator', 'user_' || p_status,
    v_target.id::TEXT, v_target.full_name,
    'Administrator changed account approval status to ' || p_status || '.'
  );

  RETURN TRUE;
END
$$;

DROP FUNCTION IF EXISTS public.admin_delete_user_profile(UUID);

REVOKE ALL ON FUNCTION public.create_own_user_profile(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_own_user_profile(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_own_driver_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_own_shipper_profile(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_own_driver_location(NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_active_driver_candidates() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_assigned_driver_profiles(UUID[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_marketplace_shipper_profiles(UUID[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_assigned_shipper_profile(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_load_customer_contact(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_own_load(NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invite_driver_to_load(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.accept_available_load(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.start_own_load(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.deliver_own_load(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.shipper_mark_own_load_delivered(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_own_assigned_load(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_own_available_load(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_user_approval(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_own_user_profile(TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_own_user_profile(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_own_driver_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_own_shipper_profile(TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_own_driver_location(NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_active_driver_candidates() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_assigned_driver_profiles(UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_marketplace_shipper_profiles(UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_assigned_shipper_profile(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_load_customer_contact(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_own_load(NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.invite_driver_to_load(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_available_load(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_own_load(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.deliver_own_load(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shipper_mark_own_load_delivered(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_own_assigned_load(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_own_available_load(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_approval(UUID, TEXT, TEXT) TO authenticated;

COMMIT;
