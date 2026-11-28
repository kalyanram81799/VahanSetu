-- ============================================================
-- ReturnRoute: Supabase SQL Setup
-- Run ALL of this in your Supabase SQL Editor at once
-- ============================================================

-- 1. Drop existing tables if re-running (safe re-run)
DROP TABLE IF EXISTS public.ratings CASCADE;
DROP TABLE IF EXISTS public.loads CASCADE;
DROP TABLE IF EXISTS public.driver_recruitments CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;

-- 2. Create users table
CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('driver', 'shipper', 'admin')),
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  -- Driver fields
  truck_type TEXT,
  truck_capacity TEXT,
  truck_number TEXT,
  license_number TEXT,
  experience_years TEXT,
  preferred_routes TEXT,
  -- Shipper fields
  company_name TEXT,
  gst_number TEXT,
  cargo_types TEXT,
  business_address TEXT,
  -- Approval & verification fields
  approval_status TEXT DEFAULT 'active' CHECK (approval_status IN ('active', 'pending_review', 'disabled', 'rejected')),
  license_status TEXT CHECK (license_status IN ('pending', 'approved', 'rejected')),
  license_submitted BOOLEAN DEFAULT FALSE,
  license_submitted_at TIMESTAMPTZ,
  preferred_language TEXT DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'te')),
  admin_message TEXT,
  preferred_locations TEXT  -- JSON array of location strings
);

-- 2.5 Create audit_logs table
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

-- 3. Create loads table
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

-- 3.5 Create ratings table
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

-- 3.6 Create driver recruitments table
CREATE TABLE public.driver_recruitments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipper_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  load_id UUID NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 4. Enable Row Level Security
-- ============================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_recruitments ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 5. Users policies — Allow all operations (no authentication)
-- ============================================================
CREATE POLICY "users_select_all"
  ON public.users FOR SELECT
  USING (true);

CREATE POLICY "users_insert_all"
  ON public.users FOR INSERT
  WITH CHECK (true);

CREATE POLICY "users_update_all"
  ON public.users FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "users_delete_all"
  ON public.users FOR DELETE
  USING (true);

-- ============================================================
-- 6. Loads policies — Allow all operations (no authentication)
-- ============================================================
CREATE POLICY "loads_select_all"
  ON public.loads FOR SELECT
  USING (true);

CREATE POLICY "loads_insert_all"
  ON public.loads FOR INSERT
  WITH CHECK (true);

CREATE POLICY "loads_update_all"
  ON public.loads FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "loads_delete_all"
  ON public.loads FOR DELETE
  USING (true);

-- ============================================================
-- 7. Ratings table policies
-- ============================================================
CREATE POLICY "ratings_select_all"
  ON public.ratings FOR SELECT
  USING (true);

CREATE POLICY "ratings_insert_all"
  ON public.ratings FOR INSERT
  WITH CHECK (true);

CREATE POLICY "ratings_update_all"
  ON public.ratings FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "ratings_delete_all"
  ON public.ratings FOR DELETE
  USING (true);

-- ============================================================
-- 7.6. Driver recruitments table policies
-- ============================================================
CREATE POLICY "driver_recruitments_select_all"
  ON public.driver_recruitments FOR SELECT
  USING (true);

CREATE POLICY "driver_recruitments_insert_all"
  ON public.driver_recruitments FOR INSERT
  WITH CHECK (true);

CREATE POLICY "driver_recruitments_update_all"
  ON public.driver_recruitments FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "driver_recruitments_delete_all"
  ON public.driver_recruitments FOR DELETE
  USING (true);

-- ============================================================
-- 7.5. Audit logs policies
-- ============================================================
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_logs_select_all"
  ON public.audit_logs FOR SELECT
  USING (true);

CREATE POLICY "audit_logs_insert_all"
  ON public.audit_logs FOR INSERT
  WITH CHECK (true);

-- ============================================================
-- 8. Enable Realtime for loads and ratings
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.loads;
ALTER PUBLICATION supabase_realtime ADD TABLE public.ratings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.driver_recruitments;

-- ============================================================
-- CRITICAL SUPABASE SETTINGS (do these in the dashboard):
-- 1. Authentication → Settings → DISABLE "Enable email confirmations"
--    (So users can log in immediately after signup)
-- 2. Authentication → URL Configuration → Site URL = http://localhost:5173
-- ============================================================
