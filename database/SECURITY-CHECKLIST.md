# Supabase profile and load security verification

Run these checks in a disposable Supabase project after applying
`20261127_secure_supabase_profiles_and_loads.sql`. Do not use production
accounts for negative tests.

## Profiles

- [ ] Anonymous clients cannot select, insert, update, or delete `public.users`.
- [ ] An authenticated user can select only the profile linked to `auth.uid()`.
- [ ] An authenticated non-admin cannot read another user's profile by changing a query filter.
- [ ] An admin with `app_metadata.role = 'admin'` can read profiles needed by the admin UI.
- [ ] Setting only `user_metadata.role = 'admin'` does not grant admin access.
- [ ] Signup RPC creates a profile only for its caller, only for `driver` or `shipper`, and only when the phone matches that Auth account's synthetic email.
- [ ] Signup RPC always creates a `pending_review` profile; driver license status starts as `pending`.
- [ ] Duplicate phones, including formatting and `91` prefix variants, cannot create a second profile.
- [ ] Direct profile INSERT/UPDATE/DELETE calls fail for `authenticated`, including attempts to change `role`, `auth_user_id`, `id`, approval/license status, or admin message.
- [ ] Profile-update RPC rejects unknown fields, role-inappropriate fields, and Auth-email/phone mismatches.
- [ ] Changing a driver's license number resets its license and approval state to pending review.
- [ ] Driver/shipper setup RPCs update only the caller's profile and cannot activate an account.
- [ ] Location RPC accepts only valid coordinates from an active, approved driver and sets its timestamp server-side.
- [ ] Admin approval/rejection/disable RPCs reject non-admin callers and cannot target admin profiles.
- [ ] Admin approval of a driver requires a submitted license; only the trusted admin RPC changes protected status fields.
- [ ] Admin deletion RPC rejects non-admin callers and cannot delete an admin profile.
- [ ] `public.users` no longer contains a password column after the migration.
- [ ] Audit logs are readable only by trusted admins and cannot be inserted or modified directly by clients.
- [ ] Profile submissions and admin decisions create audit entries transactionally.

## Loads and recruitment

- [ ] The migration confirms `loads.shipper_id` and `loads.driver_id` reference `public.users(id)`.
- [ ] Anonymous and authenticated clients cannot directly INSERT, UPDATE, or DELETE loads or mutate recruitment rows.
- [ ] An active shipper can create a load only for the profile linked to its Auth account; caller-supplied ownership is ignored.
- [ ] A shipper cannot read or manage another shipper's loads by changing filters.
- [ ] An approved active driver can read available unassigned marketplace loads and its own assigned/history loads, but not unrelated loads.
- [ ] Direct safe load reads do not return `customer_name` or `customer_phone`.
- [ ] Customer-contact RPC denies unrelated users and permits only the owning shipper or assigned driver.
- [ ] Candidate lookup returns only active license-approved drivers and does not expose phone numbers or license numbers.
- [ ] Driver-profile lookup returns contact/location details only for drivers assigned to the caller's loads.
- [ ] Shipper invitation RPC rejects other owners, inactive shippers, and unapproved/inactive drivers.
- [ ] Two concurrent driver acceptances for one available load result in exactly one successful assignment.
- [ ] Driver start is allowed only for its assigned load in `assigned` status.
- [ ] Driver and shipper delivery transitions are allowed only from `in_transit` for their own load.
- [ ] Driver release is allowed only for its own `assigned` load; it cannot release an in-transit or unrelated load.
- [ ] Shipper cancellation is allowed only for its own available, unassigned load.
- [ ] Unsupported load statuses are rejected by the database constraint.

## Application checks

- [ ] Signup, profile edits, driver/shipper setup, admin decisions, and load lifecycle actions use the matching RPCs.
- [ ] Profile refresh occurs after successful changes, and failures are shown in the existing UI.
- [ ] Existing phone-change flow restores the prior Auth email if the profile RPC rejects the change.
- [ ] Driver marketplace, shipper tracking, customer-contact, admin list, and approval screens work with the restricted field grants.
- [ ] Run `npx tsc --noEmit` from the repository root.
