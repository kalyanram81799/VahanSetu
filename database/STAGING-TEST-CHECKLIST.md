# Isolated Supabase staging validation

Use a disposable Supabase project with synthetic test accounts and data only.
Do not use production credentials or production user data. The SQL reports in
this folder are read-only and do not apply migrations.

## Migration dependency inventory

### Existing tables required before the migration

- `public.users`: `id`, `role`, `full_name`, `phone`, `created_at`,
  `approval_status`, `license_status`, `license_submitted`,
  `license_submitted_at`, `preferred_language`, `admin_message`, `truck_type`,
  `truck_capacity`, `experience_years`, `license_number`, `truck_number`,
  `preferred_routes`, `preferred_locations`, `company_name`, `gst_number`,
  `cargo_types`, and `business_address`. The migration adds
  `auth_user_id`, `current_lat`, `current_lng`, and `last_location_update`.
- `public.loads`: `id`, `shipper_id`, `driver_id`, pickup/drop coordinates and
  cities, `status`, `price`, `cargo_type`, `cargo_weight`,
  `required_vehicle_type`, `customer_name`, `customer_phone`, and `created_at`.
- `public.audit_logs`: `id`, `admin_id`, `admin_name`, `action`,
  `target_user_id`, `target_user_name`, `details`, and `created_at`.
- `auth.users`: standard Supabase Auth table with UUID `id` and `email`.
- `public.driver_recruitments` is created if absent. If it already exists, it
  must have `id`, `shipper_id`, `driver_id`, `load_id`, `status`, and
  `created_at`, with compatible UUID/text/timestamptz types.

### Existing constraints and foreign keys required

- `public.users.id` and `public.loads.id` are primary keys.
- `public.audit_logs.id` is a primary key so Edge Function audit inserts can
  verify the inserted row.
- The project schema includes role, approval-status, and license-status checks
  matching the values above. The security migration does not add or repair
  these checks; the preflight reports them as warnings if absent.
- `public.loads.shipper_id` and `public.loads.driver_id` must each reference
  `public.users(id)`. The migration aborts if these profile-ID foreign keys are
  absent or point elsewhere.
- `public.users.role` and profile status columns should retain the project's
  role/status checks. The migration adds a load-status check but verifies and
  rejects existing unsupported load statuses before doing so.
- Existing `auth_user_id` links must be non-NULL, unique, and resolve to
  `auth.users.id`; phone values must normalize to unique 10-digit values.

### Created/replaced security objects

- Unique indexes: `users_auth_user_id_unique`,
  `users_normalized_phone_unique`, and
  `driver_recruitments_load_driver_unique`.
- Foreign key: `users_auth_user_id_fkey` references `auth.users(id)` with
  `ON DELETE CASCADE`. Existing non-cascade constraints on that exact mapping
  are replaced.
- Check: `loads_status_security_check` permits only `available`, `assigned`,
  `in_transit`, and `delivered`.
- RLS is enabled on `users`, `loads`, `driver_recruitments`, and `audit_logs`.
  Existing policies on those tables are removed before the expected policies
  are created.
- Expected policies: `users_select_self_or_admin`, `users_update_self_row`,
  `loads_select_authorized`, `recruitments_select_participants_or_admin`,
  and `audit_logs_select_admin`. No old policy is a prerequisite.
- Expected security RPCs:
  `create_own_user_profile(text,text,text)`,
  `update_own_user_profile(jsonb)`,
  `submit_own_driver_profile(text,text,text,text,text,text,text)`,
  `submit_own_shipper_profile(text,text,text,text)`,
  `update_own_driver_location(numeric,numeric)`,
  `list_active_driver_candidates()`,
  `get_assigned_driver_profiles(uuid[])`,
  `get_marketplace_shipper_profiles(uuid[])`,
  `get_assigned_shipper_profile(uuid)`,
  `get_load_customer_contact(uuid)`,
  `create_own_load(numeric,numeric,numeric,numeric,numeric,numeric,text,text)`,
  `invite_driver_to_load(uuid,uuid)`,
  `accept_available_load(uuid)`,
  `start_own_load(uuid)`,
  `deliver_own_load(uuid)`,
  `shipper_mark_own_load_delivered(uuid)`,
  `release_own_assigned_load(uuid)`,
  `cancel_own_available_load(uuid)`, and
  `admin_set_user_approval(uuid,text,text)`.
- Required Supabase/PostgreSQL functions include `auth.uid()`, `auth.jwt()`,
  and `gen_random_uuid()`. The migration does not require the old
  `admin_delete_user_profile(uuid)` RPC; it drops it. Permanent account
  deletion is handled by the `admin-delete-user` Edge Function.

## Execution order

1. Create or reset a **disposable staging project** and seed only synthetic
   profiles, Auth users, loads, and recruitment rows.
2. Record pre-migration counts for `public.users`, `auth.users`, `public.loads`,
   `public.driver_recruitments`, and `public.audit_logs`. Confirm every profile
   links to exactly one Auth account. For this application's migrated snapshot,
   compare the user/Auth counts to the expected 15 profiles and 15 Auth users.
3. In the Supabase SQL Editor for staging, run
   `database/staging-preflight.sql`. Resolve every `FAIL` and inspect `WARN`
   rows before continuing. `INFO` rows describe objects the migration creates.
4. Review the migration and take a staging backup/snapshot. This checklist
   does not apply it.
5. After the preflight is clear, apply
   `database/20261127_secure_supabase_profiles_and_loads.sql` to staging only.
6. Run `database/staging-post-migration-verify.sql`. Resolve every `FAIL`;
   review every `WARN`. Compare reported profile/Auth counts with the recorded
   baseline.
7. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
   `SUPABASE_SERVICE_ROLE_KEY` in the **staging project's** Supabase Dashboard
   under Edge Function secrets. Then, from the repository root in PowerShell,
   link and deploy only to that staging project:

   ```powershell
   npx supabase link --project-ref "your-staging-project-ref"
   npx supabase functions deploy admin-delete-user
   ```

   Never pass the service-role key on a command line or put it in browser
   configuration or a `VITE_` variable. Run the behavioral cases below only
   after confirming the linked project is staging.
8. Verify application behavior with synthetic accounts, then reset/discard the
   disposable project. Do not copy test accounts or data into production.

## Behavioral test checklist

### Signup and login

- [ ] Create synthetic Supabase Auth users with the application's synthetic
  phone email format; confirm each can create exactly one driver or shipper
  profile through `create_own_user_profile`.
- [ ] Confirm signup cannot create an admin profile, assign active approval,
  or assign an approved driver license.
- [ ] Confirm duplicate normalized phones, including `91` prefix variants,
  fail without exposing other profiles.
- [ ] Sign in with valid synthetic credentials and confirm `useAuth` loads the
  linked `auth_user_id` profile. Invalid credentials do not load a profile.

### Profile updates and onboarding

- [ ] A user can update only fields allowed for their own role and sees the
  refreshed profile after success.
- [ ] Attempts to update `id`, `auth_user_id`, `role`, `approval_status`,
  `license_status`, `admin_message`, or unknown fields fail.
- [ ] Driver/shipper onboarding saves role-specific details and keeps approval
  pending until an administrator reviews the profile.
- [ ] Driver location updates accept valid coordinates only for an active,
  license-approved driver; other users and invalid coordinates are rejected.

### Loads, contact data, ratings, and recruitment

- [ ] An active shipper can create a load only under their own profile and can
  view/cancel only their own eligible loads.
- [ ] A driver sees marketplace loads without customer contact fields and sees
  only their own assigned/history loads.
- [ ] Two synthetic drivers attempting to accept the same available load
  concurrently result in exactly one successful assignment.
- [ ] Driver start, driver delivery, shipper delivery, and driver release work
  only from their permitted prior status and for the owning/assigned profile.
- [ ] Unrelated users cannot access `get_load_customer_contact`; the owning
  shipper and assigned driver can access the intended contact fields.
- [ ] Shippers see only eligible driver candidates. Driver profile/location
  details are scoped to that shipper's loads; delivered loads do not return
  live driver coordinates.
- [ ] Ratings are visible and writable only as intended by the application's
  rating policies; verify both driver and shipper rating flows. The security
  migration does not replace `ratings` policies; the repository setup script
  currently defines unconditional `ratings_*_all` policies. Treat this as a
  separate security gap and do not expose staging data until appropriate
  rating policies are configured and tested.
- [ ] Shipper invitations create pending recruitment records. Other users
  cannot mutate recruitment records directly; acceptance resolves pending
  invitations consistently.

### Audit logs and administrative actions

- [ ] Non-admin users cannot read or directly write audit logs.
- [ ] Admin reads show only the expected audit records. Profile onboarding and
  admin approval decisions create entries transactionally.
- [ ] A user whose only `user_metadata.role` is `admin` is denied admin RPC and
  Edge Function access.
- [ ] A trusted staging admin can approve/reject/disable a non-admin profile;
  non-admin callers and attempts to change an admin profile are rejected.
- [ ] Using a non-admin synthetic target, invoke the deployed
  `admin-delete-user` Edge Function as the staging admin. Confirm self-delete,
  missing target, invalid Auth link, and admin-target attempts are rejected.
- [ ] Confirm a successful deletion permanently removes the Auth account,
  cascades the linked profile, and leaves an audit entry containing the
  deleting admin Auth ID and target profile identity.
- [ ] Confirm the dashboard distinguishes Auth deletion success from audit or
  cascade-verification warnings; do not retry blindly after an outcome warning.

## Manual deployment configuration

In the staging Supabase project, ensure the Edge Function runtime has
`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. The
service-role key must be stored only as a Supabase Edge Function secret. From
the repository root, link the CLI to the staging project and deploy only to
that project:

```powershell
supabase link --project-ref <staging-project-ref>
supabase functions deploy admin-delete-user --project-ref <staging-project-ref>
```

Do not run these commands against production while performing this staging
validation.
