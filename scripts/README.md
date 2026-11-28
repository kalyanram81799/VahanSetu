# Staging administrator provisioning

`provision-staging-admin.mjs` provisions one administrator in the staging
Supabase project whose reference is hardcoded in the script. It does not read
`.env` files, accept a project URL or credentials as command-line arguments, or
use frontend signup. It creates the Auth user with trusted
`app_metadata.role = "admin"`, then creates the linked active `public.users`
profile using the server-side service-role client.

## Prerequisites

- The staging baseline and `20261127_secure_supabase_profiles_and_loads.sql`
  migration have been applied and verified. The script requires the migrated
  `public.users.auth_user_id` column and its Auth foreign key.
- No administrator exists in either staging Auth `app_metadata` or
  `public.users`, and the selected phone is unused in both.
- Use a single operator and do not run this one-time script concurrently. The
  current schema does not enforce a unique administrator role with a database
  constraint, so concurrent bootstrap attempts are not an atomic operation.
- Node.js and the repository's installed `@supabase/supabase-js` dependency are
  available.
- The staging service-role key and a strong temporary administrator password
  are available locally. Do not put either in `.env`, a `VITE_` variable, source
  control, or command-line arguments.

## Run from PowerShell

The script requires `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and
`STAGING_ADMIN_PASSWORD` in its process environment. Enter secrets through
masked prompts, then run the script from the repository root:

```powershell
$serviceKey = Read-Host "Staging service-role key" -AsSecureString
$password = Read-Host "Temporary staging admin password" -AsSecureString
$serviceKeyPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($serviceKey)
$passwordPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
  [Environment]::SetEnvironmentVariable(
    "SUPABASE_URL",
    "https://gllqvmxhczyuynklfrzs.supabase.co",
    "Process"
  )
  [Environment]::SetEnvironmentVariable(
    "SUPABASE_SERVICE_ROLE_KEY",
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($serviceKeyPtr),
    "Process"
  )
  [Environment]::SetEnvironmentVariable(
    "STAGING_ADMIN_PASSWORD",
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPtr),
    "Process"
  )
  node .\scripts\provision-staging-admin.mjs
} finally {
  [Environment]::SetEnvironmentVariable("SUPABASE_URL", $null, "Process")
  [Environment]::SetEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY", $null, "Process")
  [Environment]::SetEnvironmentVariable("STAGING_ADMIN_PASSWORD", $null, "Process")
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($serviceKeyPtr)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPtr)
  $serviceKey.Dispose()
  $password.Dispose()
}
```

The URL is also validated in the script against its hardcoded staging project
reference before any Supabase request. The script prompts for the normalized
phone and full name, then requires typing the staging confirmation phrase
before provisioning. It confirms the Auth account directly through the Admin
API because the app uses a synthetic `.invalid` email address.

## Partial failures and verification

If Auth creation succeeds but profile insertion fails, the script checks
whether the expected linked profile exists. If no profile exists, it attempts
to delete only the Auth user created by that invocation. If linkage cannot be
verified, or deletion fails, it reports the Auth user ID and explicit status
for manual reconciliation; it will not silently treat an orphan as success.
If the Auth API returns an uncertain result, inspect staging Auth before
retrying rather than deleting an account the script cannot prove it created.

After successful provisioning, sign in through the application using the
selected phone and password, choose the Admin role, and confirm the admin
dashboard and protected operations work. Re-authenticate after metadata
provisioning so the session JWT contains the updated trusted app metadata.
Run the read-only staging post-migration verifier as a separate check.

Do not use the older `set-admin-app-metadata.mjs` for this procedure. It reads
the root `.env`, has no staging-project URL guard, requires exactly two existing
admin profiles, and updates both rather than creating one staging account.
