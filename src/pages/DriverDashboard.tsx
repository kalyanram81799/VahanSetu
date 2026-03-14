import React, { useState, useEffect, useRef } from "react";
import { supabase, Load, Rating, UserProfile } from "../lib/supabase";
import {
  INDIA_CITIES,
  findClosestCity,
  haversineDistance,
  getStateFromCity,
  getAllStates,
  getCitiesByState,
} from "../lib/locations";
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
  { id: "map", label: "Find Loads", icon: "🗺️" },
  { id: "active", label: "Active Load", icon: "🚛" },
  { id: "history", label: "History", icon: "📋" },
  { id: "profile", label: "Profile", icon: "👤" },
];

export function DriverDashboard({
  profile,
  onLogout,
  onProfileUpdate,
}: Props & { onProfileUpdate: () => void }) {
  const { dark, toggle } = useTheme();
  const { toasts, toast, removeToast } = useToast();
  const [tab, setTab] = useState("map");
  const [loads, setLoads] = useState<Load[]>([]);
  const [myLoad, setMyLoad] = useState<Load | null>(null);
  const [history, setHistory] = useState<Load[]>([]);
  const [selectedLoad, setSelectedLoad] = useState<Load | null>(null);
  const [driverPos, setDriverPos] = useState<[number, number] | null>(null);

  const [ratingsByLoad, setRatingsByLoad] = useState<Record<string, Rating>>(
    {},
  );
  const [ratingSummary, setRatingSummary] = useState<{
    avg: number;
    count: number;
  } | null>(null);
  const [loadingLoads, setLoadingLoads] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [shipperProfile, setShipperProfile] = useState<UserProfile | null>(
    null,
  );
  const [cancelling, setCancelling] = useState(false);
  const [completing, setCompleting] = useState(false);
  const simInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  // driver location for filtering
  const [driverCity, setDriverCity] = useState("");
  const [driverPoint, setDriverPoint] = useState<[number, number] | null>(null);
  const [mapClickMode, setMapClickMode] = useState<"driver" | null>(null);
  const [citySuggestions, setCitySuggestions] = useState<typeof INDIA_CITIES>(
    [],
  );
  const [searchInput, setSearchInput] = useState(""); // separate state for search
  const [showLocationModal, setShowLocationModal] = useState(false); // explicit modal control
  useEffect(() => {
    console.log(
      "[debug] driverCity=",
      driverCity,
      "showModal=",
      showLocationModal,
    );
  }, [driverCity, showLocationModal]);

  // show modal on initial mount if no city selected
  useEffect(() => {
    if (!driverCity) setShowLocationModal(true);
  }, []);

  function handleDriverCitySearch(value: string) {
    setSearchInput(value); // update search input, NOT driverCity
    setCitySuggestions(
      value.length > 1
        ? INDIA_CITIES.filter((c) =>
            c.name.toLowerCase().includes(value.toLowerCase()),
          )
        : [],
    );
  }

  function selectDriverCity(city: (typeof INDIA_CITIES)[0]) {
    setDriverCity(city.name);
    setDriverPoint([city.lat, city.lng]);
    setCitySuggestions([]);
    setSearchInput(""); // clear search input
    setMapClickMode(null);
    setShowLocationModal(false);
  }

  function handleMapClick(lat: number, lng: number) {
    if (mapClickMode === "driver") {
      setDriverPoint([lat, lng]);
      const nearest = findClosestCity(lat, lng);
      setDriverCity(nearest);
      setSearchInput(""); // clear search input
      setMapClickMode(null);
      setShowLocationModal(false);
    }
  }

  useEffect(() => {
    // Only fetch and subscribe if driver has selected a city
    if (!driverCity) return; // nothing to do until location is picked

    fetchLoads();
    const channel = supabase
      .channel("loads-driver")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "loads" },
        () => fetchLoads(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [driverCity]); // refetch when driver city changes

  async function fetchRatingSummary() {
    const { data } = await supabase
      .from("ratings")
      .select("rating")
      .eq("driver_id", profile.id);

    if (!data) {
      setRatingSummary(null);
      return;
    }

    const count = data.length;
    const avg = count
      ? data.reduce((sum, item) => sum + (item.rating || 0), 0) / count
      : 0;

    setRatingSummary({ avg, count });
  }

  async function fetchRatingsForHistory(loadIds: string[]) {
    if (loadIds.length === 0) {
      setRatingsByLoad({});
      return;
    }

    const { data } = await supabase
      .from("ratings")
      .select("*")
      .in("load_id", loadIds);

    const map: Record<string, Rating> = {};
    (data || []).forEach((rating) => {
      map[rating.load_id] = rating;
    });
    setRatingsByLoad(map);
  }

  async function fetchLoads() {
    setLoadingLoads(true);
    const { data: avail } = await supabase
      .from("loads")
      .select("*")
      .eq("status", "available")
      .order("created_at", { ascending: false });

    let filtered: Load[] = [];
    if (driverCity) {
      const driverState = getStateFromCity(driverCity);
      // Filter loads that are in the same state or neighboring states
      filtered = (avail || []).filter((l) => {
        const pickupState = getStateFromCity(l.pickup_city || "");
        const dropState = getStateFromCity(l.drop_city || "");
        // Show loads if either pickup or drop is in driver's state
        return pickupState === driverState || dropState === driverState;
      });
    }

    const { data: mine } = await supabase
      .from("loads")
      .select("*")
      .eq("driver_id", profile.id)
      .in("status", ["assigned", "in_transit"])
      .maybeSingle();
    const { data: hist } = await supabase
      .from("loads")
      .select("*")
      .eq("driver_id", profile.id)
      .eq("status", "delivered")
      .order("created_at", { ascending: false });
    setLoads(filtered);
    setMyLoad(mine || null);
    const historyLoads = hist || [];
    setHistory(historyLoads);

    // Fetch driver ratings for the history and summary
    await fetchRatingsForHistory(historyLoads.map((l) => l.id));
    await fetchRatingSummary();

    setLoadingLoads(false);
  }

  async function acceptLoad(load: Load) {
    setAccepting(true);
    const { error } = await supabase
      .from("loads")
      .update({ driver_id: profile.id, status: "assigned" })
      .eq("id", load.id)
      .eq("status", "available");
    if (error) {
      toast("Failed to accept load: " + error.message, "error");
      console.error(error);
    } else {
      toast("Load accepted! Navigate to pickup.", "success");
      setSelectedLoad(null);
      setTab("active");
      startSimulation(load);
    }
    setAccepting(false);
  }

  async function cancelMyLoad() {
    if (!myLoad) return;
    setCancelling(true);
    if (simInterval.current) {
      clearInterval(simInterval.current);
      simInterval.current = null;
    }
    const { error } = await supabase
      .from("loads")
      .update({ status: "available", driver_id: null })
      .eq("id", myLoad.id);
    if (error) {
      toast("Failed to cancel load: " + error.message, "error");
      console.error(error);
    } else {
      toast("Load cancelled", "success");
      setMyLoad(null);
      fetchLoads();
    }
    setCancelling(false);
  }

  async function driverMarkDelivered() {
    if (!myLoad) return;
    setCompleting(true);
    if (simInterval.current) {
      clearInterval(simInterval.current);
      simInterval.current = null;
    }
    const { error } = await supabase
      .from("loads")
      .update({ status: "delivered" })
      .eq("id", myLoad.id);
    if (error) {
      toast("Failed to mark delivered: " + error.message, "error");
      console.error(error);
    } else {
      toast("Marked as delivered!", "success");
      fetchLoads();
    }
    setCompleting(false);
  }

  // fetch shipper profile by id
  async function fetchShipper(id: string) {
    const { data } = await supabase
      .from("users")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (data) setShipperProfile(data);
  }

  function startSimulation(load: Load) {
    let progress = 0;
    setDriverPos([load.pickup_lat, load.pickup_lng]);
    if (simInterval.current) clearInterval(simInterval.current);
    simInterval.current = setInterval(async () => {
      progress += 0.02;
      if (progress >= 1) {
        clearInterval(simInterval.current!);
        setDriverPos([load.drop_lat, load.drop_lng]);
        await supabase
          .from("loads")
          .update({ status: "in_transit" })
          .eq("id", load.id);
        toast("Arrived at pickup! En route to drop.", "info");
        return;
      }
      const lat =
        load.pickup_lat + (load.drop_lat - load.pickup_lat) * progress;
      const lng =
        load.pickup_lng + (load.drop_lng - load.pickup_lng) * progress;
      setDriverPos([lat, lng]);
    }, 2000);
  }

  // price/earnings no longer tracked
  // when myLoad changes, fetch shipper info
  useEffect(() => {
    if (myLoad) fetchShipper(myLoad.shipper_id);
    else setShipperProfile(null);
  }, [myLoad]);

  // keep driverPos updated when location is set manually
  useEffect(() => {
    if (driverPoint) {
      setDriverPos(driverPoint);
    }
  }, [driverPoint]);

  // also fetch when selectedLoad changes (for map tab info)
  useEffect(() => {
    if (selectedLoad) fetchShipper(selectedLoad.shipper_id);
    else setShipperProfile(null);
  }, [selectedLoad]);
  return (
    <>
      <div className="flex h-screen overflow-hidden bg-[rgb(var(--bg))]">
        <Sidebar
          profile={profile}
          activeTab={tab}
          tabs={TABS}
          onTabChange={setTab}
          onLogout={onLogout}
          darkToggle={<DarkToggle dark={dark} toggle={toggle} />}
        />

        {driverCity && (
          <div className="absolute top-6 left-6 z-40 bg-white dark:bg-zinc-900 rounded-lg p-3 shadow-lg">
            <p className="text-xs text-[rgb(var(--muted))] mb-1">
              📍 Your Location
            </p>
            <p className="font-semibold text-sm mb-2">{driverCity}</p>
            <button
              onClick={() => {
                setDriverCity("");
                setDriverPoint(null);
                setCitySuggestions([]);
                setSearchInput("");
                setLoads([]); // Clear loads when changing location
                setLoadingLoads(false); // Ensure loading state is reset
                setShowLocationModal(true);
              }}
              className="text-xs text-red-500 hover:underline mt-2"
            >
              Change Location
            </button>
          </div>
        )}

        <main className="flex-1 overflow-hidden flex flex-col">
          {/* Header */}
          <header className="h-16 flex items-center px-6 border-b border-zinc-100 dark:border-zinc-800 bg-[rgb(var(--surface))]/80 backdrop-blur-xl">
            <h1 className="font-display text-xl font-bold">
              {tab === "map" && "Find Available Loads"}
              {tab === "active" && "Active Load"}
              {tab === "history" && "Delivery History"}
              {tab === "profile" && "Your Profile"}
            </h1>
            {ratingSummary ? (
              <div className="ml-4 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                ⭐ {ratingSummary.avg.toFixed(1)} ({ratingSummary.count})
              </div>
            ) : null}
            {myLoad && (
              <div className="ml-4 px-3 py-1 rounded-full bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-400 text-xs font-semibold">
                Load Active
              </div>
            )}
          </header>

          <div className="flex-1 overflow-hidden flex">
            {/* Map tab */}
            {tab === "map" && (
              <>
                <div
                  className="flex-1 p-4 min-h-0 relative"
                  style={{ minHeight: 0 }}
                >
                  {mapClickMode === "driver" && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-brand-500 text-white px-6 py-3 rounded-2xl shadow-lg text-sm font-semibold animate-pulse-slow">
                      Click on map to set your location
                    </div>
                  )}
                  {loadingLoads ? (
                    <div className="w-full h-full flex items-center justify-center">
                      <Spinner size="lg" />
                    </div>
                  ) : (
                    <div style={{ height: "100%", minHeight: "500px" }}>
                      <MapView
                        loads={loads}
                        selectedLoad={selectedLoad}
                        onSelectLoad={setSelectedLoad}
                        driverPosition={driverPos}
                        mode="driver"
                        onMapClick={
                          mapClickMode === "driver" ? handleMapClick : undefined
                        }
                      />
                    </div>
                  )}
                </div>
                {/* Sidebar list */}
                <aside className="w-80 border-l border-zinc-100 dark:border-zinc-800 overflow-y-auto p-4 space-y-3">
                  {!driverPoint ? (
                    <div className="mb-4">
                      <p className="text-sm text-[rgb(var(--muted))]">
                        Select your base location to view nearby loads
                      </p>
                      <div className="relative mt-2">
                        <input
                          className="input-field"
                          placeholder="Search city or use map..."
                          value={driverCity}
                          onChange={(e) =>
                            handleDriverCitySearch(e.target.value)
                          }
                        />
                        {citySuggestions.length > 0 && (
                          <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-[rgb(var(--surface))] border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl overflow-hidden">
                            {citySuggestions.map((c) => (
                              <button
                                key={c.name}
                                type="button"
                                className="w-full text-left px-4 py-2.5 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                                onClick={() => selectDriverCity(c)}
                              >
                                {c.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="mt-2 text-sm text-brand-600 dark:text-brand-400 underline"
                        onClick={() => setMapClickMode("driver")}
                      >
                        Pick on map
                      </button>
                    </div>
                  ) : (
                    <div className="mb-4 flex items-center justify-between">
                      <p className="text-sm text-[rgb(var(--muted))]">
                        Location: {driverCity}
                      </p>
                      <button
                        className="text-xs underline"
                        onClick={() => {
                          setDriverPoint(null);
                          setDriverCity("");
                          setCitySuggestions([]);
                          setSearchInput("");
                          setLoads([]); // Clear loads when changing location
                          setLoadingLoads(false); // Ensure loading state is reset
                        }}
                      >
                        change
                      </button>
                    </div>
                  )}
                  <p className="text-sm text-[rgb(var(--muted))] font-medium">
                    {driverCity
                      ? `${loads.length} loads in ${getStateFromCity(driverCity)}`
                      : `Loads available`}
                  </p>
                  {selectedLoad && shipperProfile && (
                    <div className="mb-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800">
                      <p className="text-xs text-[rgb(var(--muted))] mb-1">
                        Shipper
                      </p>
                      <p className="text-sm font-medium">
                        {shipperProfile.full_name}
                      </p>
                      <p className="text-xs">Phone: {shipperProfile.phone}</p>
                      {shipperProfile.company_name && (
                        <p className="text-xs">
                          Company: {shipperProfile.company_name}
                        </p>
                      )}
                    </div>
                  )}
                  {loads.length === 0 && !loadingLoads && driverCity && (
                    <div className="text-center py-12 text-[rgb(var(--muted))]">
                      <div className="text-4xl mb-2">📭</div>
                      <p className="text-sm">
                        No loads in {getStateFromCity(driverCity)} right now
                      </p>
                    </div>
                  )}
                  {loads.map((load) => (
                    <LoadCard
                      key={load.id}
                      load={load}
                      selected={selectedLoad?.id === load.id}
                      onClick={() =>
                        setSelectedLoad(
                          selectedLoad?.id === load.id ? null : load,
                        )
                      }
                      action={
                        <button
                          className="btn-primary text-sm py-2 px-4 w-full mt-3 flex items-center justify-center gap-2"
                          onClick={(e) => {
                            e.stopPropagation();
                            acceptLoad(load);
                          }}
                          disabled={accepting || !!myLoad}
                        >
                          {accepting ? <Spinner size="sm" /> : null}
                          {myLoad ? "Already on a load" : "Accept Load"}
                        </button>
                      }
                    />
                  ))}
                </aside>
              </>
            )}

            {/* Profile tab */}
            {tab === "profile" && (
              <div className="flex-1 overflow-y-auto">
                <ProfilePage profile={profile} onUpdate={onProfileUpdate} />
              </div>
            )}

            {/* Active tab */}
            {tab === "active" && (
              <div className="flex-1 flex">
                <div className="flex-1 p-4 min-h-0" style={{ minHeight: 0 }}>
                  {myLoad ? (
                    <div style={{ height: "100%", minHeight: "500px" }}>
                      <MapView
                        loads={[myLoad]}
                        selectedLoad={myLoad}
                        onSelectLoad={() => {}}
                        driverPosition={driverPos}
                        mode="driver"
                      />
                    </div>
                  ) : (
                    <div className="h-full flex items-center justify-center text-[rgb(var(--muted))]">
                      <div className="text-center">
                        <div className="text-5xl mb-3">🚛</div>
                        <p className="font-semibold">No active load</p>
                        <p className="text-sm mt-1">
                          Accept a load from the map view
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                {myLoad && (
                  <aside className="w-80 border-l border-zinc-100 dark:border-zinc-800 p-6">
                    <h3 className="font-display font-bold mb-4">
                      Current Load
                    </h3>
                    <LoadCard load={myLoad} selected />

                    {/* shipper info */}
                    {shipperProfile && (
                      <div className="mt-4 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800">
                        <p className="text-xs text-[rgb(var(--muted))] mb-1">
                          Shipper
                        </p>
                        <p className="text-sm font-medium">
                          {shipperProfile.full_name}
                        </p>
                        <p className="text-xs">Phone: {shipperProfile.phone}</p>
                        {shipperProfile.company_name && (
                          <p className="text-xs">
                            Company: {shipperProfile.company_name}
                          </p>
                        )}
                        {shipperProfile.gst_number && (
                          <p className="text-xs">
                            GST: {shipperProfile.gst_number}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-4 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800">
                      <p className="text-sm font-medium mb-2 text-[rgb(var(--muted))]">
                        Status
                      </p>
                      <div className="flex itemscenter gap-2">
                        <div className="w-2 h-2 rounded-full bg-brand-500 animate-pulse" />
                        <span className="text-sm font-semibold capitalize">
                          {myLoad.status.replace("_", " ")}
                        </span>
                      </div>
                    </div>

                    {/* driver actions */}
                    <div className="mt-6 space-y-3">
                      {myLoad.status !== "delivered" && (
                        <button
                          className="btn-secondary w-full"
                          onClick={cancelMyLoad}
                          disabled={cancelling}
                        >
                          {cancelling ? <Spinner size="sm" /> : null}
                          Cancel Load
                        </button>
                      )}
                      {(myLoad.status === "in_transit" ||
                        myLoad.status === "assigned") && (
                        <button
                          className="btn-primary w-full"
                          onClick={driverMarkDelivered}
                          disabled={completing}
                        >
                          {completing ? <Spinner size="sm" /> : null}
                          Mark Delivered
                        </button>
                      )}
                    </div>
                  </aside>
                )}
              </div>
            )}

            {/* History tab */}
            {tab === "history" && (
              <div className="flex-1 p-6 overflow-y-auto">
                <div className="max-w-2xl mx-auto space-y-3">
                  {history.length === 0 ? (
                    <div className="text-center py-20 text-[rgb(var(--muted))]">
                      <div className="text-5xl mb-3">📋</div>
                      <p>No deliveries yet</p>
                    </div>
                  ) : (
                    history.map((load) => (
                      <div key={load.id} className="glass-card">
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <p className="text-sm font-semibold">
                              Load #{load.id.slice(0, 8)}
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

                        {/* Shipper details */}
                        {load.shipper_id && (
                          <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800">
                            <p className="text-xs text-[rgb(var(--muted))] mb-1">
                              Shipper
                            </p>
                            <p className="text-xs font-medium">
                              {(() => {
                                // Fetch shipper info from visible state or show loading
                                if (shipperProfile?.id === load.shipper_id) {
                                  return shipperProfile.full_name;
                                }
                                return `Shipper ID: ${load.shipper_id.slice(0, 8)}`;
                              })()}
                            </p>
                          </div>
                        )}

                        {/* Rating received */}
                        {ratingsByLoad[load.id] && (
                          <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800 mt-2">
                            <p className="text-xs text-[rgb(var(--muted))] mb-1">
                              Rating
                            </p>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold">
                                {Array.from({ length: 5 }).map((_, idx) => (
                                  <span key={idx}>
                                    {idx < ratingsByLoad[load.id].rating
                                      ? "⭐"
                                      : "☆"}
                                  </span>
                                ))}
                              </span>
                              <span className="text-xs text-[rgb(var(--muted))]">
                                ({ratingsByLoad[load.id].rating}/5)
                              </span>
                            </div>
                            {ratingsByLoad[load.id].comment && (
                              <p className="text-xs text-[rgb(var(--muted))] mt-1">
                                “{ratingsByLoad[load.id].comment}”
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </main>

        <ToastContainer toasts={toasts} remove={removeToast} />
      </div>

      {/* Location Selection Modal - rendered last to be on top */}
      {showLocationModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl p-8 max-w-md w-full mx-4">
            <h2 className="font-display text-2xl font-bold mb-2">
              Select Your Location
            </h2>
            <p className="text-sm text-[rgb(var(--muted))] mb-6">
              Choose your city to see relevant loads in your region
            </p>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Search for a city..."
                value={searchInput}
                onChange={(e) => handleDriverCitySearch(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800"
              />
              {citySuggestions.length > 0 && (
                <div className="max-h-64 overflow-y-auto space-y-2">
                  {citySuggestions.slice(0, 10).map((city) => (
                    <button
                      key={city.name}
                      onClick={() => selectDriverCity(city)}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                    >
                      {city.name}
                    </button>
                  ))}
                </div>
              )}
              <button
                onClick={() => {
                  setMapClickMode("driver");
                  setShowLocationModal(false); // hide modal so map is clickable
                }}
                className="w-full btn-secondary mt-4"
              >
                Or click on map
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function LoadCard({
  load,
  selected = false,
  onClick,
  action,
}: {
  load: Load;
  selected?: boolean;
  onClick?: () => void;
  action?: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border-2 p-4 cursor-pointer transition-all duration-200 ${
        selected
          ? "border-brand-500 bg-brand-50/50 dark:bg-brand-900/10"
          : "border-zinc-100 dark:border-zinc-800 bg-[rgb(var(--surface))] hover:border-zinc-200 dark:hover:border-zinc-700"
      }`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-xs font-mono text-[rgb(var(--muted))]">
            #{load.id.slice(0, 8)}
          </p>
        </div>
        <span
          className={`text-xs px-2 py-1 rounded-full font-medium ${
            load.status === "available"
              ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400"
              : load.status === "assigned"
                ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
                : load.status === "in_transit"
                  ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
          }`}
        >
          {load.status.replace("_", " ")}
        </span>
      </div>
      <div className="space-y-2 text-sm">
        <div className="flex items-start gap-2">
          <span className="text-brand-500 mt-0.5">●</span>
          <div>
            <p className="text-[rgb(var(--muted))] text-xs">Pickup</p>
            <p className="font-medium">
              {load.pickup_city ||
                `${load.pickup_lat.toFixed(4)}, ${load.pickup_lng.toFixed(4)}`}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <span className="text-amber-500 mt-0.5">●</span>
          <div>
            <p className="text-[rgb(var(--muted))] text-xs">Drop</p>
            <p className="font-medium">
              {load.drop_city ||
                `${load.drop_lat.toFixed(4)}, ${load.drop_lng.toFixed(4)}`}
            </p>
          </div>
        </div>
      </div>
      {action}
    </div>
  );
}
