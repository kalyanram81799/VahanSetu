# Database

Use this folder for SQL migrations, schema scripts, seed data, and Supabase setup files.

Current files:
- `supabase-setup.sql`
- `supabase-recruitment-migration.sql`
- `supabase-load-details-migration.sql`

For an existing Supabase project, run `supabase-load-details-migration.sql`
in the Supabase SQL Editor before posting loads. It adds `cargo_weight` and
the other load-detail columns used by the frontend. The application cannot run
this DDL through the public anon key.

**Warning:** `supabase-setup.sql` is destructive: it drops and recreates
application tables. Do not run it against an existing or production database.
User passwords are managed exclusively by Supabase Auth and are never stored in
`public.users`. Review and enable appropriate row-level security policies for
the application's tables before production use.