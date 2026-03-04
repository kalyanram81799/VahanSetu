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
```

---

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


