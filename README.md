<<<<<<< HEAD
# return-trip

# Return Trip Optimization System 🚚

A full-stack logistics platform that connects **Drivers** and **Shippers** to reduce empty return trips using real-time load matching and map-based tracking.

The goal of this system is to improve transport efficiency by allowing drivers to pick up return loads near their current location instead of traveling empty.

---

## 🚀 Features

### 🔐 Authentication

* Secure session handling
* Protected routes
* Role-based access (Driver / Shipper)

### 👤 Role-Based Dashboards

* Users select their role after login
* Separate dashboards for Drivers and Shippers

### 🚛 Driver Features

* View available loads on interactive map
* Accept nearby loads
* Real-time load status updates
* Track pickup → drop route
* View completed trips
* Earnings overview

### 📦 Shipper Features

* Post new loads
* Select pickup & drop locations on map
* Track assigned driver
* Monitor load status
* View load history

### 🗺 Map Integration

* Built using **Leaflet.js**
* OpenStreetMap tiles (no API key required)
* India-focused view
* Real-time marker updates
* Route visualization

### ⚡ Real-Time Updates

* Powered by Supabase Realtime
* Instant load assignment sync
* Live dashboard refresh
* Status updates without reload

---

## 🛠 Tech Stack

**Frontend**

* React (Vite)
* TypeScript
* Tailwind CSS
* Leaflet.js

**Backend**

* Supabase

  * PostgreSQL Database
  * Authentication
  * Realtime subscriptions
  * Row Level Security (RLS)

**Map Provider**

* OpenStreetMap

---

## 📂 Project Structure

```
src/
 ├── lib/
 │    └── supabase.ts
 ├── pages/
 │    ├── Login.tsx
 │    ├── RoleSelect.tsx
 │    ├── DriverDashboard.tsx
 │    └── ShipperDashboard.tsx
 ├── components/
 ├── hooks/
 └── App.tsx
```

---

## 🗄 Database Schema

### users

* id (uuid, references auth.users)
* role (driver | shipper)
* full_name
* phone
* created_at

### loads

* id (uuid)
* shipper_id
* driver_id (nullable)
* pickup_lat
* pickup_lng
* drop_lat
* drop_lng
* status (available | assigned | in_transit | delivered)
* price
* created_at

Row Level Security ensures:

* Drivers see available loads
* Shippers see only their loads
* Only assigned drivers can update their loads

---

## ⚙️ Environment Variables

Create a `.env` file in the root directory:

```
VITE_SUPABASE_URL=your_project_url
VITE_SUPABASE_ANON_KEY=your_anon_key
```

Do not commit this file to GitHub.

---

## 🔧 Supabase Setup

1. Create a new Supabase project.
2. Go to **Authentication → URL Configuration**

   * Set Site URL to:

     ```
     http://localhost:5173
     ```
   * Add same URL to Redirect URLs.
3. Enable Email provider under Authentication.
4. Create the required database tables.
5. Enable Row Level Security and add policies.

---

## ▶️ Running Locally

Install dependencies:

```
npm install
```

Start development server:

```
npm run dev
```

Open in browser:

```
http://localhost:5173
=======
# 🚛 ReturnRoute — Return Trip Optimization System

A logistics platform connecting Drivers and Shippers to reduce empty return trips using real-time load matching and map-based tracking.

---

## 🚀 Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Set up environment variables
```bash
cp .env.example .env
```
Edit `.env` with your Supabase credentials.

### 3. Run locally
```bash
npm run dev
```

---

## ☁️ Supabase Setup (Step by Step)

### Step 1: Create Supabase Project
1. Go to [supabase.com](https://supabase.com)
2. Click **New Project**
3. Choose a name and password, select a region close to India

### Step 2: Configure Authentication
1. Go to **Authentication → URL Configuration**
2. Set **Site URL**: `http://localhost:5173` (for dev) or your deployed URL
3. Add **Redirect URLs**: `http://localhost:5173`, `http://localhost:5173/**`
4. Go to **Authentication → Email** → Enable **Magic Link**
5. (Optional) Under **SMTP Settings**: Leave as default to use Supabase's built-in email (works out of the box, no external provider needed)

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

* Clarity
* Smooth interactions
* Responsive layout
* Real-time feedback

---

## 🎯 Project Objective

This project demonstrates how real-time technologies and map integrations can optimize logistics operations by reducing empty return trips. It combines authentication, database design, real-time updates, and geospatial visualization into one cohesive system.

---

## 📈 Future Improvements


* Driver rating system
* Push notifications
* Admin dashboard
* Route optimization algorithms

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

| Layer | Tech |
|-------|------|
| Frontend | React 18 + Vite + TypeScript |
| Styling | Tailwind CSS v3 |
| Backend | Supabase (PostgreSQL + Auth + Realtime) |
| Maps | Leaflet.js + OpenStreetMap |
| Fonts | Google Fonts (DM Sans, Syne) |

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
>>>>>>> 1fe961a (added return trip project)
