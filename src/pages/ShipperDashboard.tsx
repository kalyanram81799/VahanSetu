import React, { useState, useEffect } from "react";
import { supabase, Load, Rating, UserProfile } from "../lib/supabase";
import { Sidebar } from "../components/Sidebar";
import { MapView } from "../components/MapView";
import { Spinner } from "../components/Spinner";
import { DarkToggle } from "../components/DarkToggle";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "../components/ToastContainer";
import { ProfilePage } from "./ProfilePage";

interface Props {
  profile: UserProfile;
  onLogout: () => void;
  onProfileUpdate: () => void;
}

const TABS = [
  { id: "post", label: "Post Load", icon: "📦" },
  { id: "active", label: "Active Loads", icon: "🚛" },
  { id: "track", label: "Track", icon: "📍" },
  { id: "history", label: "History", icon: "📋" },
  { id: "profile", label: "Profile", icon: "👤" },
];

// city & helper moved to shared utilities
import {
  INDIA_CITIES,
  findClosestCity,
  haversineDistance,
} from "../lib/locations";

export function ShipperDashboard({
  profile,
  onLogout,
  onProfileUpdate,
}: Props & { onProfileUpdate: () => void }) {
  const { dark, toggle } = useTheme();
  const { toasts, toast, removeToast } = useToast();
  const [tab, setTab] = useState("post");

  // debug logging for tab changes
  useEffect(() => {
    if (tab === "profile")
      console.log("ShipperDashboard: profile tab activated");
  }, [tab]);
  const [loads, setLoads] = useState<Load[]>([]);
  const [selectedLoad, setSelectedLoad] = useState<Load | null>(null);
  const [loadingLoads, setLoadingLoads] = useState(true);
  const [posting, setPosting] = useState(false);

  // Post form state
  const [pickupCity, setPickupCity] = useState("");
  const [dropCity, setDropCity] = useState("");
  const [pickupPoint, setPickupPoint] = useState<[number, number] | null>(null);
  const [dropPoint, setDropPoint] = useState<[number, number] | null>(null);
  const [mapClickMode, setMapClickMode] = useState<"pickup" | "drop" | null>(
    null,
  );
  const [pickupSuggestions, setPickupSuggestions] = useState<
    typeof INDIA_CITIES
  >([]);
  const [dropSuggestions, setDropSuggestions] = useState<typeof INDIA_CITIES>(
    [],
  );

  useEffect(() => {
    fetchMyLoads();
    const channel = supabase
      .channel("loads-shipper")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "loads",
          filter: `shipper_id=eq.${profile.id}`,
        },
        () => fetchMyLoads(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchRatings(loadIds: string[]) {
    if (loadIds.length === 0) {
      setRatingsByLoad({});
      return;
    }
    const { data } = await supabase
      .from("ratings")
      .select("*")
      .in("load_id", loadIds);
    const ratingsMap: Record<string, Rating> = {};
    (data || []).forEach((r) => {
      ratingsMap[r.load_id] = r;
    });
    setRatingsByLoad(ratingsMap);
  }

  async function fetchMyLoads() {
    setLoadingLoads(true);
    const { data } = await supabase
      .from("loads")
      .select("*")
      .eq("shipper_id", profile.id)
      .order("created_at", { ascending: false });

    const loadsData = data || [];
    setLoads(loadsData);
    setLoadingLoads(false);

    // Fetch any existing ratings for these loads
    await fetchRatings(loadsData.map((l) => l.id));
  }

  function handleCitySearch(value: string, type: "pickup" | "drop") {
    if (type === "pickup") {
      setPickupCity(value);
      setPickupSuggestions(
        value.length > 1
          ? INDIA_CITIES.filter((c) =>
              c.name.toLowerCase().includes(value.toLowerCase()),
            )
          : [],
      );
    } else {
      setDropCity(value);
      setDropSuggestions(
        value.length > 1
          ? INDIA_CITIES.filter((c) =>
              c.name.toLowerCase().includes(value.toLowerCase()),
            )
          : [],
      );
    }
  }

  function selectCity(city: (typeof INDIA_CITIES)[0], type: "pickup" | "drop") {
    if (type === "pickup") {
      setPickupCity(city.name);
      setPickupPoint([city.lat, city.lng]);
      setPickupSuggestions([]);
    } else {
      setDropCity(city.name);
      setDropPoint([city.lat, city.lng]);
      setDropSuggestions([]);
    }
  }

  function handleMapClick(lat: number, lng: number) {
    if (mapClickMode === "pickup") {
      setPickupPoint([lat, lng]);
      setPickupCity(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      setMapClickMode("drop");
      toast("Pickup set! Now click to set drop point.", "info");
    } else if (mapClickMode === "drop") {
      setDropPoint([lat, lng]);
      setDropCity(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      setMapClickMode(null);
      toast("Drop point set!", "success");
    }
  }

  async function postLoad(e: React.FormEvent) {
    e.preventDefault();
    if (!pickupPoint || !dropPoint) {
      toast("Please select pickup and drop locations on the map.", "error");
      return;
    }
    setPosting(true);

    const loadData: any = {
      shipper_id: profile.id,
      pickup_lat: pickupPoint[0],
      pickup_lng: pickupPoint[1],
      drop_lat: dropPoint[0],
      drop_lng: dropPoint[1],
      // price is no longer collected, backend default (0) will apply
      status: "available",
    };

    // Add city fields if they exist in the database schema
    try {
      const pickupCity = findClosestCity(pickupPoint[0], pickupPoint[1]);
      const dropCity = findClosestCity(dropPoint[0], dropPoint[1]);
      loadData.pickup_city = pickupCity;
      loadData.drop_city = dropCity;
    } catch (e) {
      console.warn("City detection failed, proceeding without city names:", e);
    }

    console.log("Posting load with data:", loadData);

    const { error } = await supabase.from("loads").insert(loadData);
    if (error) {
      console.error("Database error:", error);
      toast("Failed to post load: " + error.message, "error");
    } else {
      toast("Load posted successfully!", "success");
      setPickupPoint(null);
      setDropPoint(null);
      setPickupCity("");
      setDropCity("");
      setTab("active");
    }
    setPosting(false);
  }

  async function markDelivered(load: Load) {
    const { error } = await supabase
      .from("loads")
      .update({ status: "delivered" })
      .eq("id", load.id);
    if (error) toast("Failed to update: " + error.message, "error");
    else toast("Marked as delivered!", "success");
  }

  const activeLoads = loads.filter((l) =>
    ["available", "assigned", "in_transit"].includes(l.status),
  );
  const historyLoads = loads.filter((l) => l.status === "delivered");

  // cache driver profiles for assigned loads
  const [driverProfiles, setDriverProfiles] = useState<
    Record<string, UserProfile>
  >({});

  // ratings keyed by load ID
  const [ratingsByLoad, setRatingsByLoad] = useState<Record<string, Rating>>(
    {},
  );
  const [ratingDrafts, setRatingDrafts] = useState<
    Record<
      string,
      {
        score: number;
        comment: string;
        submitting: boolean;
        open?: boolean;
      }
    >
  >({});

  async function fetchDriver(id: string) {
    if (driverProfiles[id]) return; // already fetched
    const { data } = await supabase
      .from("users")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (data) setDriverProfiles((p) => ({ ...p, [id]: data }));
  }

  // whenever loads change, fetch missing driver profiles for active and history loads
  useEffect(() => {
    activeLoads.forEach((l) => {
      if (l.driver_id) fetchDriver(l.driver_id);
    });
    historyLoads.forEach((l) => {
      if (l.driver_id) fetchDriver(l.driver_id);
    });
  }, [activeLoads, historyLoads]);

  async function cancelLoad(load: Load) {
    const { error } = await supabase
      .from("loads")
      .update({ status: "available", driver_id: null })
      .eq("id", load.id);
    if (error) toast("Failed to cancel: " + error.message, "error");
    else toast("Load cancelled", "success");
  }

  function toggleRatingForm(loadId: string) {
    setRatingDrafts((prev) => {
      const existing = prev[loadId] || {
        score: 5,
        comment: "",
        submitting: false,
        open: false,
      };
      return {
        ...prev,
        [loadId]: { ...existing, open: !existing.open },
      };
    });
  }

  async function submitRating(load: Load, score: number, comment: string) {
    if (!load.driver_id) {
      toast("Cannot rate a load without an assigned driver", "error");
      return;
    }

    setRatingDrafts((prev) => ({
      ...prev,
      [load.id]: { ...prev[load.id], submitting: true },
    }));

    const { error } = await supabase.from("ratings").insert({
      load_id: load.id,
      driver_id: load.driver_id,
      shipper_id: profile.id,
      rating: score,
      comment: comment.trim() || null,
    });

    if (error) {
      toast("Failed to submit rating: " + error.message, "error");
      console.error(error);
    } else {
      toast("Rating submitted!", "success");
      await fetchRatings([load.id]);
      setRatingDrafts((prev) => ({
        ...prev,
        [load.id]: { ...prev[load.id], open: false },
      }));
    }

    setRatingDrafts((prev) => ({
      ...prev,
      [load.id]: { ...prev[load.id], submitting: false },
    }));
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[rgb(var(--bg))]">
      <Sidebar
        profile={profile}
        activeTab={tab}
        tabs={TABS}
        onTabChange={setTab}
        onLogout={onLogout}
        darkToggle={<DarkToggle dark={dark} toggle={toggle} />}
      />

      <main className="flex-1 overflow-hidden flex flex-col">
        <header className="h-16 flex items-center px-6 border-b border-zinc-100 dark:border-zinc-800 bg-[rgb(var(--surface))]/80 backdrop-blur-xl">
          <h1 className="font-display text-xl font-bold">
            {tab === "post" && "Post a New Load"}
            {tab === "active" && "Active Loads"}
            {tab === "track" && "Track Load"}
            {tab === "history" && "Delivery History"}
            {tab === "profile" && "Your Profile"}
          </h1>
          <div className="ml-auto text-sm text-[rgb(var(--muted))]">
            {activeLoads.length} active loads
          </div>
        </header>

        <div className="flex-1 overflow-hidden flex">
          {/* Post Load */}
          {tab === "post" && (
            <>
              <div
                className="flex-1 p-4 min-h-0 relative"
                style={{ minHeight: 0 }}
              >
                {mapClickMode && (
                  <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-brand-500 text-white px-6 py-3 rounded-2xl shadow-lg text-sm font-semibold animate-pulse-slow">
                    Click on map to set {mapClickMode} point
                  </div>
                )}
                <div style={{ height: "100%", minHeight: "500px" }}>
                  <MapView
                    loads={[]}
                    selectedLoad={null}
                    onSelectLoad={() => {}}
                    mode="shipper"
                    onMapClick={handleMapClick}
                    pickupPoint={pickupPoint}
                    dropPoint={dropPoint}
                  />
                </div>
              </div>
              <aside className="w-80 border-l border-zinc-100 dark:border-zinc-800 p-6 overflow-y-auto">
                <form onSubmit={postLoad} className="space-y-5">
                  <h3 className="font-display font-bold">Load Details</h3>

                  {/* City search with suggestions */}
                  <div className="relative">
                    <label className="block text-sm font-medium mb-2">
                      Pickup Location
                    </label>
                    <input
                      className="input-field"
                      placeholder="Search city or use map..."
                      value={pickupCity}
                      onChange={(e) =>
                        handleCitySearch(e.target.value, "pickup")
                      }
                    />
                    {pickupSuggestions.length > 0 && (
                      <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-[rgb(var(--surface))] border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl overflow-hidden">
                        {pickupSuggestions.map((c) => (
                          <button
                            key={c.name}
                            type="button"
                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                            onClick={() => selectCity(c, "pickup")}
                          >
                            {c.name}
                          </button>
                        ))}
                      </div>
                    )}
                    {pickupPoint && (
                      <p className="text-xs text-brand-500 mt-1">
                        ✓ {pickupPoint[0].toFixed(4)},{" "}
                        {pickupPoint[1].toFixed(4)}
                      </p>
                    )}
                  </div>

                  <div className="relative">
                    <label className="block text-sm font-medium mb-2">
                      Drop Location
                    </label>
                    <input
                      className="input-field"
                      placeholder="Search city or use map..."
                      value={dropCity}
                      onChange={(e) => handleCitySearch(e.target.value, "drop")}
                    />
                    {dropSuggestions.length > 0 && (
                      <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-[rgb(var(--surface))] border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl overflow-hidden">
                        {dropSuggestions.map((c) => (
                          <button
                            key={c.name}
                            type="button"
                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                            onClick={() => selectCity(c, "drop")}
                          >
                            {c.name}
                          </button>
                        ))}
                      </div>
                    )}
                    {dropPoint && (
                      <p className="text-xs text-brand-500 mt-1">
                        ✓ {dropPoint[0].toFixed(4)}, {dropPoint[1].toFixed(4)}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={`flex-1 py-2 text-sm rounded-xl border-2 transition-all font-medium ${mapClickMode === "pickup" ? "border-brand-500 bg-brand-50 dark:bg-brand-900/20 text-brand-700" : "border-zinc-200 dark:border-zinc-700"}`}
                      onClick={() =>
                        setMapClickMode(
                          mapClickMode === "pickup" ? null : "pickup",
                        )
                      }
                    >
                      📤 Set Pickup
                    </button>
                    <button
                      type="button"
                      className={`flex-1 py-2 text-sm rounded-xl border-2 transition-all font-medium ${mapClickMode === "drop" ? "border-brand-500 bg-brand-50 dark:bg-brand-900/20 text-brand-700" : "border-zinc-200 dark:border-zinc-700"}`}
                      onClick={() =>
                        setMapClickMode(mapClickMode === "drop" ? null : "drop")
                      }
                    >
                      📥 Set Drop
                    </button>
                  </div>

                  <button
                    type="submit"
                    className="btn-primary w-full flex items-center justify-center gap-2"
                    disabled={posting || !pickupPoint || !dropPoint}
                  >
                    {posting ? <Spinner size="sm" /> : null}
                    {posting ? "Posting..." : "Post Load"}
                  </button>
                </form>
              </aside>
            </>
          )}

          {/* Active Loads */}
          {tab === "active" && (
            <div className="flex-1 p-6 overflow-y-auto">
              {loadingLoads ? (
                <div className="h-full flex items-center justify-center">
                  <Spinner size="lg" />
                </div>
              ) : activeLoads.length === 0 ? (
                <div className="text-center py-20 text-[rgb(var(--muted))]">
                  <div className="text-5xl mb-3">📦</div>
                  <p>No active loads. Post one!</p>
                </div>
              ) : (
                <div className="max-w-2xl mx-auto space-y-4">
                  {activeLoads.map((load) => (
                    <div key={load.id} className="glass-card">
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <p className="text-xs font-mono text-[rgb(var(--muted))]">
                            #{load.id.slice(0, 8)}
                          </p>
                        </div>
                        <span
                          className={`text-xs px-3 py-1.5 rounded-full font-semibold ${
                            load.status === "available"
                              ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400"
                              : load.status === "assigned"
                                ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
                                : "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {load.status.replace("_", " ")}
                        </span>
                      </div>

                      {/* locations */}
                      <div className="grid grid-cols-2 gap-4 mb-4">
                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-1">
                            Pickup
                          </p>
                          <p className="text-sm font-medium">
                            {load.pickup_city ||
                              `${load.pickup_lat.toFixed(4)}, ${load.pickup_lng.toFixed(4)}`}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-1">
                            Drop
                          </p>
                          <p className="text-sm font-medium">
                            {load.drop_city ||
                              `${load.drop_lat.toFixed(4)}, ${load.drop_lng.toFixed(4)}`}
                          </p>
                        </div>
                      </div>

                      {/* driver info */}
                      {load.driver_id && driverProfiles[load.driver_id] && (
                        <div className="mb-4 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-1">
                            Driver
                          </p>
                          <p className="text-sm font-medium">
                            {driverProfiles[load.driver_id].full_name}
                          </p>
                          <p className="text-xs">
                            Phone: {driverProfiles[load.driver_id].phone}
                          </p>
                          {driverProfiles[load.driver_id].truck_number && (
                            <p className="text-xs">
                              Truck:{" "}
                              {driverProfiles[load.driver_id].truck_number}
                            </p>
                          )}
                        </div>
                      )}

                      {/* actions */}
                      <div className="flex gap-2">
                        {(load.status === "available" ||
                          load.status === "assigned" ||
                          load.status === "in_transit") && (
                          <button
                            onClick={() => cancelLoad(load)}
                            className="btn-secondary flex-1 text-sm py-2"
                          >
                            Cancel
                          </button>
                        )}
                        {load.status === "in_transit" && (
                          <button
                            onClick={() => markDelivered(load)}
                            className="btn-primary flex-1 text-sm py-2"
                          >
                            Mark as Delivered ✓
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Track */}
          {tab === "track" && (
            <div className="flex-1 flex">
              <div className="flex-1 p-4 min-h-0" style={{ minHeight: 0 }}>
                <div style={{ height: "100%", minHeight: "500px" }}>
                  <MapView
                    loads={activeLoads.filter((l) => l.driver_id)}
                    selectedLoad={selectedLoad}
                    onSelectLoad={setSelectedLoad}
                    mode="shipper"
                  />
                </div>
              </div>
              <aside className="w-72 border-l border-zinc-100 dark:border-zinc-800 p-4 overflow-y-auto">
                <p className="text-sm font-medium text-[rgb(var(--muted))] mb-3">
                  Assigned loads
                </p>
                {activeLoads
                  .filter((l) => l.driver_id)
                  .map((load) => (
                    <div
                      key={load.id}
                      className={`p-4 rounded-2xl mb-3 cursor-pointer border-2 transition-all ${selectedLoad?.id === load.id ? "border-brand-500 bg-brand-50 dark:bg-brand-900/10" : "border-zinc-100 dark:border-zinc-800"}`}
                      onClick={() => setSelectedLoad(load)}
                    >
                      <p className="text-xs font-mono text-[rgb(var(--muted))]">
                        #{load.id.slice(0, 8)}
                      </p>

                      <p className="text-xs text-brand-500 mt-1 capitalize">
                        {load.status.replace("_", " ")}
                      </p>
                      {load.driver_id && driverProfiles[load.driver_id] && (
                        <p className="text-xs mt-1">
                          Driver: {driverProfiles[load.driver_id].full_name}
                        </p>
                      )}
                      <div className="mt-2 flex gap-2">
                        <button
                          onClick={() => cancelLoad(load)}
                          className="btn-secondary text-xs py-1 px-2"
                        >
                          Cancel
                        </button>
                        {load.status === "in_transit" && (
                          <button
                            onClick={() => markDelivered(load)}
                            className="btn-primary text-xs py-1 px-2"
                          >
                            Delivered
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                {activeLoads.filter((l) => l.driver_id).length === 0 && (
                  <div className="text-center py-12 text-[rgb(var(--muted))] text-sm">
                    No assigned loads yet
                  </div>
                )}
              </aside>
            </div>
          )}

          {/* History */}
          {tab === "profile" && (
            <div className="flex-1 overflow-y-auto">
              <ProfilePage profile={profile} onUpdate={onProfileUpdate} />
            </div>
          )}
          {tab === "history" && (
            <div className="flex-1 p-6 overflow-y-auto">
              <div className="max-w-2xl mx-auto">
                <div className="glass-card mb-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-[rgb(var(--muted))]">
                        Total Shipped
                      </p>
                      <p className="font-display text-3xl font-bold">
                        {historyLoads.length} loads
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[rgb(var(--muted))]">
                        Total Spend
                      </p>
                      <p className="font-display text-3xl font-bold text-brand-600 dark:text-brand-400">
                        {/* not shown */}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="space-y-3">
                  {historyLoads.map((load) => (
                    <div key={load.id} className="glass-card">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <p className="text-sm font-semibold">
                            #{load.id.slice(0, 8)}
                          </p>
                          <p className="text-xs text-[rgb(var(--muted))]">
                            {new Date(load.created_at).toLocaleDateString(
                              "en-IN",
                            )}
                          </p>
                        </div>
                        <span className="text-xs bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-full">
                          Delivered
                        </span>
                      </div>

                      {/* Pickup and Drop locations */}
                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-0.5">
                            Pickup
                          </p>
                          <p className="text-xs font-medium">
                            {load.pickup_city ||
                              `${load.pickup_lat.toFixed(3)}, ${load.pickup_lng.toFixed(3)}`}
                          </p>
                        </div>
                        <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-0.5">
                            Drop
                          </p>
                          <p className="text-xs font-medium">
                            {load.drop_city ||
                              `${load.drop_lat.toFixed(3)}, ${load.drop_lng.toFixed(3)}`}
                          </p>
                        </div>
                      </div>

                      {/* Driver details */}
                      {load.driver_id && driverProfiles[load.driver_id] && (
                        <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-1">
                            Driver
                          </p>
                          <p className="text-xs font-medium">
                            {driverProfiles[load.driver_id].full_name}
                          </p>
                          <p className="text-xs">
                            {driverProfiles[load.driver_id].phone}
                          </p>
                          {driverProfiles[load.driver_id].truck_number && (
                            <p className="text-xs">
                              Truck:{" "}
                              {driverProfiles[load.driver_id].truck_number}
                            </p>
                          )}

                          {/* Rating */}
                          <div className="mt-3 border-t border-zinc-200 dark:border-zinc-700 pt-3">
                            <p className="text-xs text-[rgb(var(--muted))] mb-1">
                              Your Rating
                            </p>
                            {ratingsByLoad[load.id] ? (
                              <div className="flex flex-col gap-1">
                                <div className="text-sm font-semibold">
                                  {Array.from({ length: 5 }).map((_, idx) => (
                                    <span key={idx}>
                                      {idx < ratingsByLoad[load.id].rating
                                        ? "⭐"
                                        : "☆"}
                                    </span>
                                  ))}
                                </div>
                                {ratingsByLoad[load.id].comment && (
                                  <p className="text-xs text-[rgb(var(--muted))]">
                                    {ratingsByLoad[load.id].comment}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div>
                                {!ratingDrafts[load.id]?.open ? (
                                  <button
                                    onClick={() => toggleRatingForm(load.id)}
                                    className="text-sm text-brand-600 hover:underline"
                                  >
                                    Rate driver
                                  </button>
                                ) : (
                                  <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                      {Array.from({ length: 5 }).map(
                                        (_, idx) => {
                                          const score = idx + 1;
                                          const selected =
                                            ratingDrafts[load.id]?.score >=
                                            score;
                                          return (
                                            <button
                                              key={score}
                                              type="button"
                                              onClick={() =>
                                                setRatingDrafts((prev) => ({
                                                  ...prev,
                                                  [load.id]: {
                                                    ...prev[load.id],
                                                    score,
                                                  },
                                                }))
                                              }
                                              className={`text-2xl ${
                                                selected
                                                  ? "text-amber-500"
                                                  : "text-zinc-400"
                                              }`}
                                            >
                                              ★
                                            </button>
                                          );
                                        },
                                      )}
                                    </div>
                                    <textarea
                                      value={
                                        ratingDrafts[load.id]?.comment || ""
                                      }
                                      onChange={(e) =>
                                        setRatingDrafts((prev) => ({
                                          ...prev,
                                          [load.id]: {
                                            ...prev[load.id],
                                            comment: e.target.value,
                                          },
                                        }))
                                      }
                                      className="w-full input-field resize-none"
                                      rows={2}
                                      placeholder="Leave a comment (optional)"
                                    />
                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={() =>
                                          submitRating(
                                            load,
                                            ratingDrafts[load.id]?.score || 5,
                                            ratingDrafts[load.id]?.comment ||
                                              "",
                                          )
                                        }
                                        disabled={
                                          ratingDrafts[load.id]?.submitting
                                        }
                                        className="btn-primary text-sm flex-1"
                                      >
                                        {ratingDrafts[load.id]?.submitting
                                          ? "Submitting..."
                                          : "Submit Rating"}
                                      </button>
                                      <button
                                        onClick={() =>
                                          toggleRatingForm(load.id)
                                        }
                                        className="btn-secondary text-sm"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  {historyLoads.length === 0 && (
                    <div className="text-center py-12 text-[rgb(var(--muted))]">
                      <div className="text-4xl mb-2">📋</div>
                      <p>No completed deliveries yet</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <ToastContainer toasts={toasts} remove={removeToast} />
    </div>
  );
}
