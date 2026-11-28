-- Run this once for existing Supabase projects.
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS cargo_type TEXT;
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS cargo_weight NUMERIC;
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS required_vehicle_type TEXT;
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS customer_name TEXT;
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS customer_phone TEXT;