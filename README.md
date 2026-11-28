# 🚛 Vahana Setu — Logistics Technology Platform

A modern **LogTech platform** designed to enhance efficiency in transportation and supply chain operations using real-time data, geospatial tracking, and intelligent coordination between stakeholders.

---

## 🎯 Domain

**Transportation & Logistics Technology (LogTech)**

This project focuses on applying real-time systems, map-based visualization, and distributed platform design to improve operational workflows in freight and logistics ecosystems.

---

## 🧠 Project Objective

To demonstrate how modern web technologies, real-time databases, and geospatial tools can be integrated to build scalable solutions for logistics and transportation management.

---

## 🧱 Project Structure

- `frontend/` - React + Vite application
- `backend/` - API or ML service layer
- `database/` - Supabase SQL migrations and schema scripts

The current app still runs from the root scripts, but the code is now organized so frontend, backend, and database concerns stay separated.

## Deploy (Vercel + Render + Supabase)

The repository includes `vercel.json` and `render.yaml` for the frontend and
FastAPI service. Deploy the backend first, then configure the frontend with its
public API URL.

### 1. Configure Supabase

Create a Supabase project and configure the database schema and required
migrations in the Supabase SQL Editor. Get the project URL and anon/public key
from **Project Settings → API**.

> **Do not run `database/supabase-setup.sql` on an existing or production
> database.** It drops and recreates application tables. User passwords are
> managed exclusively by Supabase Auth and are never stored in `public.users`.
> Review database row-level security policies before production use.

### 2. Deploy the API to Render

1. Create a Render **Blueprint** from this repository and approve the
   `render.yaml` service.
2. Add `TOMTOM_API_KEY` in the Render service environment if live traffic data
   is needed. It is optional; do not add it to the frontend.
3. Wait for the service health check to pass at `/health`. The API's interactive
   documentation is available at `/docs`.

The local OSM PBF is not required for the API to start and is excluded from
Git. The Render Free deployment does not download or process the full-country
PBF. Without OSM data, ML predictions, profit calculations, recommendations,
and TomTom traffic calls remain available; custom OSM/A* route generation is
reported as unavailable and retains the candidate distance.

The route-training and historical-accident CSVs are packaged under
`backend/data`, within the Render service root. The `/health` endpoint is used
as the Render health check.

### Deploy the permanent admin deletion function

The admin dashboard invokes the `admin-delete-user` Supabase Edge Function.
Apply the reviewed database migration first; it removes the profile-only
deletion RPC and enforces the `auth_user_id` foreign-key cascade. The function
deletes the linked Auth account through the Auth Admin API, then verifies that
the profile was removed by that cascade.

1. In the Supabase Dashboard, open **Project Settings → Edge Functions →
   Secrets** and confirm `SUPABASE_SERVICE_ROLE_KEY` is available to functions.
   If it must be added, store it there using the project's service-role/secret
   key. Never place it in a frontend variable, a `VITE_` variable, source code,
   or a committed environment file. `SUPABASE_URL` and `SUPABASE_ANON_KEY` are
   also required by the function runtime.
2. From the repository root, link the Supabase CLI to the intended project if
   needed, then deploy:

   ```powershell
   supabase link --project-ref <project-ref>
   supabase functions deploy admin-delete-user --project-ref <project-ref>
   ```

   `supabase/config.toml` enables JWT verification for this function. The
   function additionally validates the caller's access token with Auth and
   checks the caller's trusted `app_metadata.role`.
3. Test deletion only with a non-admin test account in a non-production project.
   Confirm the linked Auth user and profile are removed and the admin audit log
   records `user_deleted`.

After the Vercel site is deployed, set the Render service's `CORS_ORIGINS`
environment variable to the exact Vercel origin, for example
`https://your-project.vercel.app`. For a custom domain, include that origin too.
Separate multiple origins with commas. It is intentionally not wildcarded; an
unset variable denies browser cross-origin access.

### 3. Deploy the frontend to Vercel

1. Import the repository in Vercel with the repository root as the project
   directory. `vercel.json` configures the Vite build and SPA fallback.
2. Add these environment variables in Vercel for every environment you deploy:
   - `VITE_ML_API_URL`: the Render API base URL, with no trailing slash
     (for example, `https://vahan-setu-api.onrender.com`)
   - `VITE_SUPABASE_URL`: your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY`: your Supabase anon/public key
3. Redeploy after setting or changing environment variables.

Only public values belong in `VITE_` variables because they are embedded in
browser code. Keep `TOMTOM_API_KEY` and other private credentials in Render's
environment settings.

### 4. Verify

- Open `https://<your-render-service>.onrender.com/health` and confirm it
  returns `{"status":"ok","service":"return-trip-optimizer-ml"}`.
- Open the Vercel site, refresh a nested route, and test a route prediction.
- On the frontend host, confirm the build completed after environment
  variables were added.

For local development, copy `.env.example` to `.env`, fill in the Supabase
values, then run `npm ci` and `npm run dev`. Start the API separately as
described in [backend/README.md](backend/README.md).
