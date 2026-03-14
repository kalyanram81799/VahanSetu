# 🚛 Vahan Setu — Return Trip Optimization System

A logistics platform connecting Drivers and Shippers to reduce empty return trips using real-time load matching and map-based tracking.

---

## 🚀 What’s New in This Version

✅ **Admin role added** (for project operator)

- Admins can view and delete drivers/ shippers
- Admin can view driver rating summaries

✅ **Driver rating system**

- After a load is delivered, shippers can rate drivers (1-5 stars + comment)
- Ratings appear on driver dashboard (average + per-load details)

---

## 🛠 Tech Stack

- React + TypeScript + Vite
- Tailwind CSS for styling
- Supabase for database + realtime
- Leaflet.js for maps (OpenStreetMap tiles)

---

## ⚙️ Environment Variables

Create a `.env` file in the project root (do not commit this file):

```bash
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_ADMIN_SECRET=some-secret-code
```

`VITE_ADMIN_SECRET` is used to protect admin signups (only people who know the secret can create an admin account).

---

## 🗄 Database Setup

Run the SQL in `supabase-setup.sql` inside the Supabase SQL editor. It creates:

- `users` (drivers, shippers, and admin)
- `loads` (posted loads & status)
- `ratings` (shipper ratings for drivers)

---

## ▶️ Run Locally

Install dependencies:

```bash
npm install
```

Start dev server:

```bash
npm run dev
```

Open in browser:

```
http://localhost:5173
```

---

## 🧠 Admin Login (Operator Access)

1. Set `VITE_ADMIN_SECRET` in your `.env`.
2. Sign up and choose the **Admin** role.
3. Enter the secret code when prompted.

Admin users can then manage (delete) driver and shipper accounts from the Admin Dashboard.

### Step 3: Run SQL Schema

1. Go to **SQL Editor** in Supabase dashboard
2. Paste the contents of `supabase-setup.sql`
3. Click **Run**

### Step 4: Enable Realtime

1. Go to **Database → Replication**
2. Enable the `loads` table for realtime

### Step 5: Get credentials

1. Go to **Settings → API**
2. Copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public key** → `VITE_SUPABASE_ANON_KEY`

---

## 📁 Project Structure

```
src/
├── lib/
│   └── supabase.ts          # Supabase client + types
├── hooks/
│   ├── useAuth.ts            # Session management
│   ├── useTheme.ts           # Dark/light mode
│   └── useToast.ts           # Toast notifications
├── components/
│   ├── MapView.tsx           # Leaflet map (no API key needed)
│   ├── Sidebar.tsx           # Navigation sidebar
│   ├── DarkToggle.tsx        # Theme toggle button
│   ├── Spinner.tsx           # Loading spinner
│   └── ToastContainer.tsx    # Toast notifications
├── pages/
│   ├── Login.tsx             # Magic link login
│   ├── RoleSelect.tsx        # Choose driver/shipper + profile
│   ├── DriverDashboard.tsx   # Driver features
│   └── ShipperDashboard.tsx  # Shipper features
├── App.tsx                   # Route logic
├── main.tsx
└── index.css                 # Tailwind + custom styles
>>>>>>> 1fe961a (added return trip project)
```

---

<<<<<<< HEAD

## 📌 Design Approach

The UI follows a clean, modern SaaS style inspired by minimal dashboard systems.
Focus areas:

- Clarity
- Smooth interactions
- Responsive layout
- Real-time feedback

---

## 🎯 Project Objective

This project demonstrates how real-time technologies and map integrations can optimize logistics operations by reducing empty return trips. It combines authentication, database design, real-time updates, and geospatial visualization into one cohesive system.

---

## 📈 Future Improvements

- Driver rating system
- Push notifications
- Admin dashboard
- Route optimization algorithms

---

## 📜 License

This project is built for academic and demonstration purposes.

=======

## ✨ Features

### 🔐 Authentication

- Supabase Magic Link (email OTP) — no password needed
- Session persisted across refreshes
- Protected routes based on auth state

### 🚛 Driver Dashboard

- **Find Loads**: Interactive Leaflet map centered on India showing available loads
- **Accept Load**: One-click to claim a load; real-time sync removes it from others
- **Live Tracking**: Simulated GPS tracking with smooth marker movement
- **History**: View all completed deliveries
- **Earnings**: Summary of total earnings and trip stats

### 📦 Shipper Dashboard

- **Post Load**: Type city name for auto-suggestions OR click directly on the map
- **Track**: See assigned drivers on the map
- **Mark Delivered**: Update load status when complete
- **History**: View all past shipments with spend summary

### 🗺️ Map Features

- Leaflet + OpenStreetMap (no API key!)
- India-centered view
- Custom emoji markers for pickup, drop, driver
- Dotted route line between pickup and drop
- Click-to-set pickup/drop (shipper)

### ⚡ Real-time

- Supabase Realtime subscriptions
- When a driver accepts a load → instantly disappears from all other drivers
- Live status updates across dashboards

---

## 🎨 Design

- **Dark/Light mode** with system preference detection
- **Glassmorphism** cards and sidebar
- **DM Sans** + **Syne** typography
- Teal brand colors (`#14b8a6`)
- Smooth animations and transitions
- Mobile-responsive layout

---

## 🛠️ Tech Stack

| Layer    | Tech                                    |
| -------- | --------------------------------------- |
| Frontend | React 18 + Vite + TypeScript            |
| Styling  | Tailwind CSS v3                         |
| Backend  | Supabase (PostgreSQL + Auth + Realtime) |
| Maps     | Leaflet.js + OpenStreetMap              |
| Fonts    | Google Fonts (DM Sans, Syne)            |

---

## ⚠️ Common Issues

**Magic link email not received?**

- Check spam folder
- Wait 60 seconds between attempts (Supabase rate limits)
- Ensure Site URL is set correctly in Supabase Auth settings

**Map not loading?**

- Ensure you included Leaflet CSS in `index.html` (already included)
- Check browser console for errors

**RLS policy errors?**

- Make sure you ran the full `supabase-setup.sql`
- Verify your user exists in `public.users` before posting loads

**"Missing env variables" error?**

- Copy `.env.example` to `.env` and fill in your Supabase credentials
  > > > > > > > 1fe961a (added return trip project)
