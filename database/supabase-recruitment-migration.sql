-- Idempotent migration: add driver_recruitments to existing Supabase projects

CREATE TABLE IF NOT EXISTS public.driver_recruitments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipper_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  load_id UUID NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.driver_recruitments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'driver_recruitments'
      AND policyname = 'driver_recruitments_select_all'
  ) THEN
    CREATE POLICY "driver_recruitments_select_all"
      ON public.driver_recruitments FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'driver_recruitments'
      AND policyname = 'driver_recruitments_insert_all'
  ) THEN
    CREATE POLICY "driver_recruitments_insert_all"
      ON public.driver_recruitments FOR INSERT
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'driver_recruitments'
      AND policyname = 'driver_recruitments_update_all'
  ) THEN
    CREATE POLICY "driver_recruitments_update_all"
      ON public.driver_recruitments FOR UPDATE
      USING (true)
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'driver_recruitments'
      AND policyname = 'driver_recruitments_delete_all'
  ) THEN
    CREATE POLICY "driver_recruitments_delete_all"
      ON public.driver_recruitments FOR DELETE
      USING (true);
  END IF;
END $$;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.driver_recruitments;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
  END;
END $$;
