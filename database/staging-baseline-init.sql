-- Baseline schema for an empty Supabase staging project.
-- Apply this before 20261127_secure_supabase_profiles_and_loads.sql.
-- This file intentionally creates no policies, triggers, or seed data.

BEGIN;

DO $$
DECLARE
  existing_tables TEXT;
BEGIN
  SELECT string_agg(required.table_name, ', ' ORDER BY required.table_name)
  INTO existing_tables
  FROM (VALUES
    ('public.users'),
    ('public.audit_logs'),
    ('public.loads'),
    ('public.ratings'),
    ('public.driver_recruitments')
  ) AS required(table_name)
  WHERE to_regclass(required.table_name) IS NOT NULL;

  IF existing_tables IS NOT NULL THEN
    RAISE EXCEPTION
      'Staging baseline initialization aborted: required table(s) already exist: %. No changes were made.',
      existing_tables;
  END IF;
END
$$;

CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('driver', 'shipper', 'admin')),
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  truck_type TEXT,
  truck_capacity TEXT,
  truck_number TEXT,
  license_number TEXT,
  experience_years TEXT,
  preferred_routes TEXT,
  company_name TEXT,
  gst_number TEXT,
  cargo_types TEXT,
  business_address TEXT,
  approval_status TEXT DEFAULT 'active'
    CHECK (approval_status IN ('active', 'pending_review', 'disabled', 'rejected')),
  license_status TEXT
    CHECK (license_status IN ('pending', 'approved', 'rejected')),
  license_submitted BOOLEAN DEFAULT FALSE,
  license_submitted_at TIMESTAMPTZ,
  preferred_language TEXT DEFAULT 'en'
    CHECK (preferred_language IN ('en', 'hi', 'te')),
  admin_message TEXT,
  preferred_locations TEXT
);

CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id TEXT NOT NULL,
  admin_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target_user_id TEXT NOT NULL,
  target_user_name TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.loads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipper_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  driver_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  pickup_lat NUMERIC NOT NULL,
  pickup_lng NUMERIC NOT NULL,
  pickup_city TEXT,
  drop_lat NUMERIC NOT NULL,
  drop_lng NUMERIC NOT NULL,
  drop_city TEXT,
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'assigned', 'in_transit', 'delivered')),
  price NUMERIC NOT NULL DEFAULT 0,
  cargo_type TEXT,
  cargo_weight NUMERIC,
  required_vehicle_type TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id UUID NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  shipper_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (load_id)
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.loads FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.ratings FROM PUBLIC, anon, authenticated;

COMMIT;
