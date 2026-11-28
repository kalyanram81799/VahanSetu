import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bug,
  CircleHelp,
  Gauge,
  History,
  Languages,
  Map,
  Mic,
  MicOff,
  PackageSearch,
  Sparkles,
  Truck,
  User,
} from "lucide-react";
import {
  LOAD_SAFE_COLUMNS,
  Load,
  ProfileRatingSummary,
  Rating,
  UserProfile,
  supabase,
} from "../lib/supabase";
import {
  findClosestCity,
  haversineDistance,
  INDIA_CITIES,
} from "../lib/locations";
import { Sidebar } from "../components/Sidebar";
import { Navbar } from "../components/Navbar";
import { DriverStatsCards } from "../components/DriverStatsCards";
import {
  NearbyLoads,
  DriverLoadCard,
  ShipperInsight,
} from "../components/NearbyLoads";
import { RecommendedLoads } from "../components/RecommendedLoads";
import { ActiveLoadPanel } from "../components/ActiveLoadPanel";
import { DriverMapPanel } from "../components/DriverMapPanel";
import { DriverAnalytics } from "../components/DriverAnalytics";
import { AIAdvisor } from "../components/AIAdvisor";
import { Spinner } from "../components/Spinner";
import { DarkToggle } from "../components/DarkToggle";
import { NotificationItem } from "../components/NotificationBell";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "../components/ToastContainer";
import { ProfilePage } from "./ProfilePage";
import { NotificationsPagePanel } from "../components/NotificationsPagePanel";
import { useTranslation } from "react-i18next";
import SpeechRecognition, {
  useSpeechRecognition,
} from "react-speech-recognition";
import {
  DIESEL_COST_PER_KM,
  recommendRouteProfits,
  predictRouteProfit,
} from "../lib/mlApi";

interface Props {
  profile: UserProfile;
  onLogout: () => void;
  onProfileUpdate: () => void;
}

type DriverTab =
  | "dashboard"
  | "nearby"
  | "recommended"
  | "active"
  | "notifications"
  | "history"
  | "map"
  | "analytics"
  | "profile"
  | "help";

type LoadSource = "nearby" | "recommended" | "return";
type VoiceLanguage = "en-US" | "hi-IN" | "te-IN";
type VoiceGender = "female" | "male";

interface ShipperStats {
  posted: number;
  delivered: number;
}

const TRUCK_RANK: Record<string, number> = {
  mini: 1,
  medium: 2,
  heavy: 3,
};

const TRAFFIC_HOTSPOTS: Array<[number, number]> = [
  [17.385, 78.4867],
  [16.5062, 80.648],
  [12.9716, 77.5946],
];

const ACCIDENT_ZONES: Array<[number, number]> = [
  [17.2473, 80.1514],
  [15.3647, 75.1337],
  [19.076, 72.8777],
];

const TRAFFIC_HOTSPOT_RADIUS_KM = 25;
const ACCIDENT_ZONE_RADIUS_KM = 20;

function countRouteZones(
  pickup: [number, number],
  drop: [number, number],
  zones: Array<[number, number]>,
  radiusKm: number,
) {
  const midpoint: [number, number] = [
    (pickup[0] + drop[0]) / 2,
    (pickup[1] + drop[1]) / 2,
  ];
  return zones.filter(
    (zone) =>
      haversineDistance(zone, pickup) <= radiusKm ||
      haversineDistance(zone, midpoint) <= radiusKm ||
      haversineDistance(zone, drop) <= radiusKm,
  ).length;
}

function normalizeTruckType(value?: string | null) {
  return value?.trim().toLowerCase() || "medium";
}

function isTruckCompatible(
  driverType?: string | null,
  requiredType?: string | null,
) {
  if (!requiredType) return true;
  const driverRank = TRUCK_RANK[normalizeTruckType(driverType)] || 2;
  const requiredRank = TRUCK_RANK[normalizeTruckType(requiredType)] || 2;
  return driverRank >= requiredRank;
}

function formatCargoWeight(load: Load) {
  if (load.cargo_weight) return `${load.cargo_weight} tons`;
  return Number(load.price || 0) > 7000 ? "12 tons" : "5 tons";
}

function toFinite(value: number) {
  return Number.isFinite(value) ? value : 0;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function distanceToClosest(
  point: [number, number],
  list: Array<[number, number]>,
) {
  return Math.min(...list.map((target) => haversineDistance(point, target)));
}

function demandForLoad(load: Load, demandBuckets: Record<string, number>) {
  const key = `${load.pickup_lat.toFixed(1)}:${load.pickup_lng.toFixed(1)}`;
  const maxBucket = Math.max(...Object.values(demandBuckets), 1);
  const thisBucket = demandBuckets[key] || 1;
  return clamp((thisBucket / maxBucket) * 100, 10, 100);
}

function buildLoadCard(
  load: Load,
  driverPosition: [number, number] | null,
  driverType: string,
  driverRating: number,
  demandBuckets: Record<string, number>,
): DriverLoadCard {
  const pickup = [load.pickup_lat, load.pickup_lng] as [number, number];
  const drop = [load.drop_lat, load.drop_lng] as [number, number];
  const routeDistanceKm = haversineDistance(pickup, drop);
  const distanceKm = driverPosition
    ? haversineDistance(driverPosition, pickup)
    : routeDistanceKm;
  const compatible = isTruckCompatible(driverType, load.required_vehicle_type);
  const cargoWeight = Number(load.cargo_weight || 6);
  const midpoint: [number, number] = [
    (pickup[0] + drop[0]) / 2,
    (pickup[1] + drop[1]) / 2,
  ];
  const trafficHotspotCount = countRouteZones(
    pickup,
    drop,
    TRAFFIC_HOTSPOTS,
    TRAFFIC_HOTSPOT_RADIUS_KM,
  );
  const accidentZoneCount = countRouteZones(
    pickup,
    drop,
    ACCIDENT_ZONES,
    ACCIDENT_ZONE_RADIUS_KM,
  );

  const trafficPenalty = clamp(
    100 - distanceToClosest(midpoint, TRAFFIC_HOTSPOTS) * 4,
    5,
    90,
  );
  const accidentPenalty = clamp(
    100 - distanceToClosest(midpoint, ACCIDENT_ZONES) * 5,
    5,
    90,
  );
  const roadConditionScore = clamp(100 - routeDistanceKm * 0.8, 35, 96);

  const safetyScore = clamp(
    100 -
      trafficPenalty * 0.35 -
      accidentPenalty * 0.45 +
      roadConditionScore * 0.25,
    0,
    100,
  );

  const demandLevel = demandForLoad(load, demandBuckets);
  const distanceScore = clamp(100 - distanceKm * 1.8, 0, 100);
  const weightScore = clamp(100 - Math.max(0, cargoWeight - 4) * 6, 35, 100);
  const compatibilityScore = compatible ? 100 : 20;
  const trafficScore = clamp(100 - trafficPenalty, 0, 100);
  const accidentScore = clamp(100 - accidentPenalty, 0, 100);

  const efficiencyScore = clamp(
    distanceScore * 0.28 +
      trafficScore * 0.2 +
      accidentScore * 0.18 +
      weightScore * 0.12 +
      compatibilityScore * 0.16 +
      demandLevel * 0.06,
    0,
    100,
  );

  const recommendationScore = clamp(
    efficiencyScore * 0.45 + safetyScore * 0.35 + demandLevel * 0.2,
    0,
    100,
  );

  return {
    ...load,
    distanceKm,
    efficiencyScore,
    safetyScore,
    demandLevel,
    recommendationScore,
    trafficHotspotCount,
    accidentZoneCount,
    cargoTypeLabel: load.cargo_type || "Mixed Freight",
    cargoWeightLabel: formatCargoWeight(load),
    truckTypeLabel: load.required_vehicle_type || "Medium",
  };
}

function getWeekdayLabel(date: Date) {
  return date.toLocaleDateString("en-IN", { weekday: "short" });
}

export function DriverDashboard({ profile, onLogout, onProfileUpdate }: Props) {
  const { dark, toggle } = useTheme();
  const { toasts, toast, removeToast } = useToast();
  const { t } = useTranslation();
  const {
    transcript,
    resetTranscript,
    browserSupportsSpeechRecognition,
    listening,
  } = useSpeechRecognition();

  const [activeTab, setActiveTab] = useState<DriverTab>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [availableLoads, setAvailableLoads] = useState<Load[]>([]);
  const [assignedLoads, setAssignedLoads] = useState<Load[]>([]);
  const [myLoad, setMyLoad] = useState<Load | null>(null);
  const [history, setHistory] = useState<Load[]>([]);
  const [selectedLoad, setSelectedLoad] = useState<DriverLoadCard | null>(null);
  const [shipperProfile, setShipperProfile] = useState<UserProfile | null>(
    null,
  );
  const [shipperInsights, setShipperInsights] = useState<
    Record<string, ShipperInsight>
  >({});
  const [ratingsByLoad, setRatingsByLoad] = useState<Record<string, Rating>>(
    {},
  );
  const [ratingSummary, setRatingSummary] = useState<{
    avg: number;
    count: number;
  }>({
    avg: 4.6,
    count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [processingLifecycle, setProcessingLifecycle] = useState(false);
  const [driverPos, setDriverPos] = useState<[number, number] | null>(
    profile.current_lat != null && profile.current_lng != null
      ? [profile.current_lat, profile.current_lng]
      : null,
  );
  const [driverCity, setDriverCity] = useState(
    profile.current_lat != null && profile.current_lng != null
      ? findClosestCity(profile.current_lat, profile.current_lng)
      : "",
  );
  const [locationTrackingActive, setLocationTrackingActive] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [showLocationFallback, setShowLocationFallback] = useState(false);
  const [locationSearch, setLocationSearch] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [debugRealtime, setDebugRealtime] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>("en-US");
  const [voiceGender, setVoiceGender] = useState<VoiceGender>("female");
  const [acceptedRecommendationIds, setAcceptedRecommendationIds] = useState<
    string[]
  >([]);
  const [mlPrediction, setMlPrediction] = useState<number | null>(null);
  const [predictedDeliveryHours, setPredictedDeliveryHours] = useState<number | null>(null);
  const [mlLoading, setMlLoading] = useState(false);
  const [mlRouteProfits, setMlRouteProfits] = useState<Record<string, number>>(
    {},
  );
  const [mlRouteSignals, setMlRouteSignals] = useState<Record<string, {
    traffic: number;
    accidents: number;
    condition: string;
  }>>({});
  const [mlRouteGeometry, setMlRouteGeometry] = useState<Record<string, [number, number][]>>({});
  const [mlRouteDistances, setMlRouteDistances] = useState<Record<string, number>>({});

  const locationSyncSupportedRef = useRef(true);
  const nearbyLoadIdsRef = useRef<string[]>([]);
  const returnTripIdsRef = useRef<string[]>([]);
  const lastStatusRef = useRef<Load["status"] | null>(null);
  const assignedAvailableIdsRef = useRef<string[]>([]);
  const assignedLoadIdsRef = useRef<string[]>([]);
  const processedRealtimeEventIdsRef = useRef<string[]>([]);
  const initialAssignedNotifiedRef = useRef(false);
  const notificationDedupeKeysRef = useRef<string[]>([]);

  const tabs = useMemo(
    () =>
      [
        {
          id: "dashboard",
          label: t("tabDashboard"),
          icon: <Gauge className="w-4 h-4" />,
        },
        {
          id: "nearby",
          label: t("tabNearbyLoads"),
          icon: <PackageSearch className="w-4 h-4" />,
        },
        {
          id: "recommended",
          label: t("tabRecommendedLoads"),
          icon: <Sparkles className="w-4 h-4" />,
        },
        {
          id: "active",
          label: t("tabActiveLoad"),
          icon: <Truck className="w-4 h-4" />,
        },
        {
          id: "notifications",
          label: t("notifications"),
          icon: <span>🔔</span>,
        },
        {
          id: "history",
          label: t("tabTripsHistory"),
          icon: <History className="w-4 h-4" />,
        },
        {
          id: "map",
          label: t("tabMapView"),
          icon: <Map className="w-4 h-4" />,
        },
        {
          id: "analytics",
          label: t("tabAnalytics"),
          icon: <BarChart3 className="w-4 h-4" />,
        },
        {
          id: "profile",
          label: t("profile"),
          icon: <User className="w-4 h-4" />,
        },
        {
          id: "help",
          label: t("tabHelp"),
          icon: <CircleHelp className="w-4 h-4" />,
        },
      ] as Array<{ id: DriverTab; label: string; icon: React.ReactNode }>,
    [t],
  );

  function addNotification(
    title: string,
    message: string,
    tone: NotificationItem["tone"] = "info",
    dedupeKey?: string,
  ) {
    const key = dedupeKey || `${title}:${message}`;
    if (notificationDedupeKeysRef.current.includes(key)) return;

    notificationDedupeKeysRef.current = [
      ...notificationDedupeKeysRef.current.slice(-49),
      key,
    ];

    setNotifications((items) =>
      [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          title,
          message,
          tone,
          unread: true,
          createdAt: new Date().toISOString(),
        },
        ...items,
      ].slice(0, 25),
    );
  }

  function speakFeedback(messages: { en: string; hi: string; te: string }) {
    if (!("speechSynthesis" in window)) return;

    const utterance = new SpeechSynthesisUtterance();
    if (voiceLanguage === "hi-IN") {
      utterance.text = messages.hi;
    } else if (voiceLanguage === "te-IN") {
      utterance.text = messages.te;
    } else {
      utterance.text = messages.en;
    }

    utterance.lang = voiceLanguage;
    const voices = window.speechSynthesis.getVoices();
    const genderToken = voiceGender.toLowerCase();
    const preferredVoice =
      voices.find(
        (voice) =>
          voice.lang
            .toLowerCase()
            .startsWith(voiceLanguage.toLowerCase().split("-")[0]) &&
          voice.name.toLowerCase().includes(genderToken),
      ) ||
      voices.find((voice) =>
        voice.lang
          .toLowerCase()
          .startsWith(voiceLanguage.toLowerCase().split("-")[0]),
      ) ||
      voices[0];

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  function speakThenRun(
    messages: { en: string; hi: string; te: string },
    action: () => void,
  ) {
    speakFeedback(messages);
    window.setTimeout(action, 250);
  }

  function fetchNearbyLoads() {
    setActiveTab("nearby");
  }

  function openMapView() {
    setActiveTab("map");
  }

  function startVoiceListening() {
    if (!browserSupportsSpeechRecognition) {
      toast("Voice assistant is not supported in this browser.", "info");
      return;
    }
    SpeechRecognition.startListening({
      language: voiceLanguage,
      continuous: false,
    });
  }

  function executeVoiceCommandFromTranscript() {
    const command = transcript.trim();
    if (!command) {
      toast("No voice command captured. Please try again.", "info");
      speakFeedback({
        en: "No command captured. Please try again.",
        hi: "कोई कमांड नहीं मिली, कृपया फिर से कोशिश करें।",
        te: "ఆదేశం వినిపించలేదు, దయచేసి మళ్లీ ప్రయత్నించండి.",
      });
      return;
    }
    handleVoiceCommand(command);
    resetTranscript();
  }

  async function fetchRatingSummary() {
    const { data, error } = await supabase.rpc(
      "get_profile_rating_summaries",
      { p_driver_ids: [profile.id] },
    );
    if (error) {
      toast("Failed to load your rating summary: " + error.message, "error");
      return;
    }

    const summary = ((data || []) as ProfileRatingSummary[])[0];
    setRatingSummary({
      avg: summary ? Number(summary.average_rating) : 4.6,
      count: summary ? Number(summary.rating_count) : 0,
    });
  }

  useEffect(() => {
    if (!selectedLoad && !myLoad) {
      setMlPrediction(null);
      setPredictedDeliveryHours(null);
      return;
    }

    const routeSource = selectedLoad || myLoad;
    if (!routeSource) return;

    const payload = {
      start_city: routeSource.pickup_city || findClosestCity(routeSource.pickup_lat, routeSource.pickup_lng),
      end_city: routeSource.drop_city || findClosestCity(routeSource.drop_lat, routeSource.drop_lng),
      distance_km: Number(haversineDistance([routeSource.pickup_lat, routeSource.pickup_lng], [routeSource.drop_lat, routeSource.drop_lng]).toFixed(1)),
      fuel_cost: Number(
        (haversineDistance(
          [routeSource.pickup_lat, routeSource.pickup_lng],
          [routeSource.drop_lat, routeSource.drop_lng],
        ) * DIESEL_COST_PER_KM).toFixed(2),
      ),
      toll_cost: Number((routeSource.price * 0.08).toFixed(2)),
      payload_tons: Number((routeSource.cargo_weight || 6).toString().replace(/[^0-9.]/g, "") || 6),
      urgency_level: routeSource.price > 12000 ? 4 : 2,
      return_trip: Boolean(routeSource.status === "available" || routeSource.id.includes("return")),
    };

    setMlLoading(true);
    predictRouteProfit(payload)
      .then((result) => {
        setMlPrediction(result.estimated_profit);
        setPredictedDeliveryHours(result.predicted_delivery_hours);
      })
      .catch(() => {
        setMlPrediction(null);
        setPredictedDeliveryHours(null);
      })
      .finally(() => setMlLoading(false));
  }, [selectedLoad, myLoad]);

  async function fetchRatingsForHistory(loadIds: string[]) {
    if (!loadIds.length) {
      setRatingsByLoad({});
      return;
    }
    const { data } = await supabase
      .from("ratings")
      .select("*")
      .in("load_id", loadIds);
    const next: Record<string, Rating> = {};
    (data || []).forEach((item) => {
      next[item.load_id] = item;
    });
    setRatingsByLoad(next);
  }

  async function fetchShipperInsights(loads: Load[]) {
    const shipperIds = Array.from(
      new Set(loads.map((item) => item.shipper_id)),
    );

    const [profilesResult, shipperLoadsResult] = await Promise.all([
      supabase.rpc("get_marketplace_shipper_profiles", {
        p_shipper_ids: shipperIds,
      }),
      supabase
        .from("loads")
        .select("shipper_id, status")
        .in("shipper_id", shipperIds),
    ]);

    const profiles = (profilesResult.data || []) as Array<{
      id: string;
      full_name: string;
      company_name: string | null;
      phone: string | null;
    }>;
    const shipperLoads = shipperLoadsResult.data || [];
    const profileMap = Object.fromEntries(
      profiles.map((item) => [item.id, item]),
    );

    const statsMap: Record<string, ShipperStats> = {};
    shipperIds.forEach((shipperId) => {
      const postedLoads = shipperLoads.filter(
        (load) => load.shipper_id === shipperId,
      );
      const delivered = postedLoads.filter(
        (load) => load.status === "delivered",
      ).length;
      statsMap[shipperId] = {
        posted: postedLoads.length,
        delivered,
      };
    });

    const next: Record<string, ShipperInsight> = {};
    shipperIds.forEach((shipperId) => {
      const stats = statsMap[shipperId];
      const completionRate = stats.posted
        ? (stats.delivered / stats.posted) * 100
        : 0;
      const badges: string[] = [];
      if (stats.posted >= 5 && completionRate >= 70)
        badges.push("Verified Shipper");

      const profileRow = profileMap[shipperId];
      next[shipperId] = {
        shipperId,
        companyName:
          profileRow?.company_name || profileRow?.full_name || "Shipper",
        phone: profileRow?.phone || "",
        location: "",
        loadsPosted: stats.posted,
        completionRate,
        badges,
      };
    });

    setShipperInsights(next);
  }

  async function fetchShipper(shipperId: string) {
    const { data, error } = await supabase.rpc(
      "get_assigned_shipper_profile",
      { p_shipper_id: shipperId },
    );
    if (error) {
      console.error("Unable to load assigned shipper details:", error);
      setShipperProfile(null);
      return;
    }
    setShipperProfile(data?.[0] || null);
  }

  async function fetchLoads() {
    setLoading(true);
    const [availableResult, mineResult, historyResult] = await Promise.all([
      supabase
        .from("loads")
        .select(LOAD_SAFE_COLUMNS)
        .eq("status", "available")
        .order("created_at", { ascending: false }),
      supabase
        .from("loads")
        .select(LOAD_SAFE_COLUMNS)
        .eq("driver_id", profile.id)
        .in("status", ["available", "assigned", "in_transit"])
        .order("created_at", { ascending: false }),
      supabase
        .from("loads")
        .select(LOAD_SAFE_COLUMNS)
        .eq("driver_id", profile.id)
        .eq("status", "delivered")
        .order("created_at", { ascending: false }),
    ]);

    setAvailableLoads(availableResult.data || []);
    const mineLoads = await attachCustomerContacts(mineResult.data || []);
    setAssignedLoads(mineLoads);
    setMyLoad(mineLoads[0] || null);
    const completedLoads = await attachCustomerContacts(historyResult.data || []);
    setHistory(completedLoads);

    await Promise.all([
      fetchRatingsForHistory(completedLoads.map((item) => item.id)),
      fetchRatingSummary(),
      fetchShipperInsights([
        ...(availableResult.data || []),
        ...completedLoads,
      ]),
    ]);

    setLoading(false);
  }

  async function attachCustomerContacts(loads: Load[]) {
    return Promise.all(
      loads.map(async (load) => {
        const { data, error } = await supabase.rpc(
          "get_load_customer_contact",
          { p_load_id: load.id },
        );
        if (error) {
          console.error("Unable to load authorized customer contact:", error);
          return load;
        }
        const contact = data?.[0];
        return {
          ...load,
          customer_name: contact?.customer_name || undefined,
          customer_phone: contact?.customer_phone || undefined,
        };
      }),
    );
  }

  async function syncDriverLocation(lat: number, lng: number) {
    setDriverPos([lat, lng]);
    setDriverCity(findClosestCity(lat, lng));
    setLocationTrackingActive(true);
    setLocationError("");

    if (!locationSyncSupportedRef.current) return;

    const { error } = await supabase.rpc("update_own_driver_location", {
      p_lat: lat,
      p_lng: lng,
    });

    if (error) {
      const message = error.message.toLowerCase();
      if (
        message.includes("current_lat") ||
        message.includes("current_lng") ||
        message.includes("last_location_update") ||
        message.includes("schema cache")
      ) {
        locationSyncSupportedRef.current = false;
      } else {
        console.error(error);
      }
    }
  }

  useEffect(() => {
    fetchLoads();

    const channel = supabase
      .channel("driver-dashboard-loads")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "loads" },
        () => fetchLoads(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id]);

  useEffect(() => {
    const notificationChannel = supabase
      .channel(`driver-load-notifications-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "loads",
        },
        (payload: any) => {
          if (debugRealtime) {
            console.log("[DriverDashboard][Realtime loads]", payload);
          }

          const newDriverId = payload.new?.driver_id as string | undefined;
          const oldDriverId = payload.old?.driver_id as string | undefined;
          const belongsToCurrentDriver =
            newDriverId === profile.id || oldDriverId === profile.id;

          if (!belongsToCurrentDriver) return;

          const eventId = `${payload.eventType}-${payload.new?.id || payload.old?.id || "unknown"}-${payload.new?.updated_at || payload.old?.updated_at || Date.now()}`;
          if (processedRealtimeEventIdsRef.current.includes(eventId)) return;

          processedRealtimeEventIdsRef.current = [
            ...processedRealtimeEventIdsRef.current.slice(-19),
            eventId,
          ];

          const row = payload.new || payload.old;
          const pickupLabel =
            row?.pickup_city ||
            (row?.pickup_lat != null && row?.pickup_lng != null
              ? `${Number(row.pickup_lat).toFixed(2)}, ${Number(row.pickup_lng).toFixed(2)}`
              : "Pickup");
          const dropLabel =
            row?.drop_city ||
            (row?.drop_lat != null && row?.drop_lng != null
              ? `${Number(row.drop_lat).toFixed(2)}, ${Number(row.drop_lng).toFixed(2)}`
              : "Drop");

          if (payload.eventType === "INSERT") {
            toast(
              `New load assigned: ${pickupLabel} → ${dropLabel}`,
              "success",
            );
            addNotification(
              "New load assigned",
              `${pickupLabel} → ${dropLabel}`,
              "success",
            );
            speakFeedback({
              en: "A new load has been assigned to you.",
              hi: "आपको नया लोड असाइन किया गया है।",
              te: "మీకు కొత్త లోడ్ అసైన్ చేయబడింది.",
            });
            return;
          }

          if (payload.eventType === "UPDATE") {
            const status = String(payload.new?.status || "");
            const unassignedByShipper =
              oldDriverId === profile.id && newDriverId !== profile.id;

            if (unassignedByShipper) {
              toast("Assigned load has been cancelled by shipper.", "error");
              addNotification(
                "Load cancelled",
                `${pickupLabel} → ${dropLabel}`,
                "warning",
                `cancelled-${row?.id || pickupLabel}-${dropLabel}`,
              );
              speakFeedback({
                en: "The assigned load has been cancelled.",
                hi: "असाइन किया हुआ लोड रद्द कर दिया गया है।",
                te: "అసైన్ చేసిన లోడ్ రద్దు చేయబడింది.",
              });
            } else if (status === "in_transit") {
              toast("Your load is now in transit.", "info");
              addNotification(
                "Load in transit",
                `${pickupLabel} → ${dropLabel}`,
                "info",
                `in-transit-${row?.id || pickupLabel}-${dropLabel}`,
              );
              speakFeedback({
                en: "Your load is now in transit.",
                hi: "आपका लोड अब ट्रांजिट में है।",
                te: "మీ లోడ్ ఇప్పుడు ప్రయాణంలో ఉంది.",
              });
            } else if (status === "delivered") {
              toast("Load delivered successfully!", "success");
              addNotification(
                "Load delivered",
                `${pickupLabel} → ${dropLabel}`,
                "success",
                `delivered-${row?.id || pickupLabel}-${dropLabel}`,
              );
              speakFeedback({
                en: "Load delivered successfully.",
                hi: "लोड सफलतापूर्वक डिलीवर हो गया है।",
                te: "లోడ్ విజయవంతంగా డెలివర్ అయింది.",
              });
            } else if (status === "assigned") {
              toast("A load is waiting for your acceptance.", "info");
              addNotification(
                "Load awaiting acceptance",
                `${pickupLabel} → ${dropLabel}`,
                "info",
                `assigned-${row?.id || pickupLabel}-${dropLabel}`,
              );
              speakFeedback({
                en: "A load is waiting for your acceptance.",
                hi: "एक लोड आपकी स्वीकृति का इंतज़ार कर रहा है।",
                te: "ఒక లోడ్ మీ ఆమోదం కోసం వేచి ఉంది.",
              });
            }
            return;
          }

          if (payload.eventType === "DELETE") {
            toast("Assigned load has been cancelled by shipper.", "error");
            addNotification(
              "Load cancelled",
              `${pickupLabel} → ${dropLabel}`,
              "warning",
              `deleted-${row?.id || pickupLabel}-${dropLabel}`,
            );
            speakFeedback({
              en: "The assigned load has been cancelled.",
              hi: "असाइन किया हुआ लोड रद्द कर दिया गया है।",
              te: "అసైన్ చేసిన లోడ్ రద్దు చేయబడింది.",
            });
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(notificationChannel);
    };
  }, [profile.id, toast, debugRealtime]);

  useEffect(() => {
    if (initialAssignedNotifiedRef.current) return;
    if (assignedLoads.length === 0) return;

    const counts = assignedLoads.reduce(
      (acc, load) => {
        acc[load.status] = (acc[load.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    const summary = [
      counts.assigned ? `${counts.assigned} assigned` : null,
      counts.in_transit ? `${counts.in_transit} in transit` : null,
      counts.available ? `${counts.available} available` : null,
    ]
      .filter(Boolean)
      .join(", ");

    addNotification(
      "Active load summary",
      summary || `${assignedLoads.length} active loads in your queue.`,
      "info",
      `initial-active-loads-${profile.id}`,
    );
    initialAssignedNotifiedRef.current = true;
  }, [assignedLoads, profile.id]);

  useEffect(() => {
    const shipperId = myLoad?.shipper_id || selectedLoad?.shipper_id;
    if (!shipperId) {
      setShipperProfile(null);
      return;
    }
    fetchShipper(shipperId);
  }, [myLoad, selectedLoad]);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported on this device.");
      setShowLocationFallback(true);
      return;
    }

    let cancelled = false;
    let watchId: number | null = null;

    const handleSuccess = (position: GeolocationPosition) => {
      if (cancelled) return;
      syncDriverLocation(position.coords.latitude, position.coords.longitude);
    };

    const handleError = (error: GeolocationPositionError) => {
      if (cancelled) return;
      setLocationTrackingActive(false);

      let message = "Live location unavailable. Use fallback city selection.";
      if (error.code === error.PERMISSION_DENIED) {
        message =
          "Location permission denied. Allow location access in browser site settings.";
      } else if (error.code === error.POSITION_UNAVAILABLE) {
        message =
          "Current position is unavailable. Turn on device GPS/network location and retry.";
      } else if (error.code === error.TIMEOUT) {
        message =
          "Location request timed out. Move to open sky or improve network and retry.";
      }

      if (!window.isSecureContext) {
        message = `${message} Open the app on localhost or HTTPS.`;
      }

      setLocationError(message);
      setShowLocationFallback(true);
    };

    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    });

    watchId = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 20000,
    });

    return () => {
      cancelled = true;
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [profile.id]);

  const demandBuckets = useMemo(() => {
    return availableLoads.reduce(
      (acc, load) => {
        const key = `${load.pickup_lat.toFixed(1)}:${load.pickup_lng.toFixed(1)}`;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
  }, [availableLoads]);

  const enrichedLoads = useMemo(() => {
    const driverType = normalizeTruckType(profile.truck_type);
    return availableLoads
      .map((load) =>
        buildLoadCard(
          load,
          driverPos,
          driverType,
          ratingSummary.avg,
          demandBuckets,
        ),
      )
      .filter((load) =>
        isTruckCompatible(driverType, load.required_vehicle_type),
      );
  }, [
    availableLoads,
    driverPos,
    profile.truck_type,
    ratingSummary.avg,
    demandBuckets,
  ]);

  const nearbyLoads = useMemo(
    () =>
      enrichedLoads.filter(
        (load) => Number.isFinite(load.distanceKm) && load.distanceKm <= 50,
      ),
    [enrichedLoads],
  );

  useEffect(() => {
    if (!enrichedLoads.length) {
      setMlRouteProfits({});
      return;
    }

    const routes = enrichedLoads.map((load) => ({
      route_id: load.id,
      start_city:
        load.pickup_city || findClosestCity(load.pickup_lat, load.pickup_lng),
      end_city: load.drop_city || findClosestCity(load.drop_lat, load.drop_lng),
      distance_km: haversineDistance(
        [load.pickup_lat, load.pickup_lng],
        [load.drop_lat, load.drop_lng],
      ),
      fuel_cost: 0,
      toll_cost: Number((Number(load.price || 0) * 0.08).toFixed(2)),
      payload_tons: Number(load.cargo_weight || 6),
      urgency_level: Number(load.price || 0) > 12000 ? 4 : 2,
      return_trip: load.status === "available" || load.id.includes("return"),
      traffic_hotspot_count: load.trafficHotspotCount,
      accident_zone_count: load.accidentZoneCount,
      pickup_lat: load.pickup_lat,
      pickup_lng: load.pickup_lng,
      drop_lat: load.drop_lat,
      drop_lng: load.drop_lng,
    }));

    recommendRouteProfits(routes)
      .then((result) => {
        const profits: Record<string, number> = {};
        const liveSignals: Record<string, {
          traffic: number;
          accidents: number;
          condition: string;
        }> = {};
        const routeGeometry: Record<string, [number, number][]> = {};
        const routeDistances: Record<string, number> = {};
        result.routes.forEach((route) => {
          if (route.route_id) {
            profits[route.route_id] = route.calculated_profit;
            liveSignals[route.route_id] = {
              traffic: route.route?.traffic_hotspot_count ?? 0,
              accidents: route.route?.accident_zone_count ?? 0,
              condition: route.route?.traffic_condition ?? "unknown",
            };
            const coordinates = route.route_geometry?.coordinates;
            if (Number.isFinite(route.distance_km)) {
              routeDistances[route.route_id] = route.distance_km;
            }
            if (coordinates && coordinates.length > 1) {
              routeGeometry[route.route_id] = coordinates.map(([lng, lat]) => [lat, lng]);
            }
          }
        });
        setMlRouteProfits(profits);
        setMlRouteSignals(liveSignals);
        setMlRouteGeometry(routeGeometry);
        setMlRouteDistances(routeDistances);
      })
      .catch(() => {
        setMlRouteProfits({});
        setMlRouteSignals({});
        setMlRouteGeometry({});
        setMlRouteDistances({});
      });
  }, [enrichedLoads]);

  const recommendedLoads = useMemo(
    () =>
      [...enrichedLoads]
        .map((load) => ({
          ...load,
          liveTrafficIncidentCount: mlRouteSignals[load.id]?.traffic,
          liveAccidentCount: mlRouteSignals[load.id]?.accidents,
          liveTrafficCondition: mlRouteSignals[load.id]?.condition,
        }))
        .sort(
          (a, b) =>
            (mlRouteProfits[b.id] ?? -Infinity) -
              (mlRouteProfits[a.id] ?? -Infinity) ||
            b.recommendationScore - a.recommendationScore,
        )
        .slice(0, 8),
    [enrichedLoads, mlRouteProfits, mlRouteSignals],
  );

  const returnTripLoads = useMemo(() => {
    if (myLoad || history.length === 0) return [];
    const latestDelivered = history[0];
    const latestDrop: [number, number] = [
      latestDelivered.drop_lat,
      latestDelivered.drop_lng,
    ];
    return enrichedLoads
      .filter(
        (load) =>
          haversineDistance(latestDrop, [load.pickup_lat, load.pickup_lng]) <=
          60,
      )
      .sort((a, b) => b.recommendationScore - a.recommendationScore)
      .slice(0, 5);
  }, [myLoad, history, enrichedLoads]);

  const driverMapLoads = useMemo(() => {
    const list: Load[] = [...nearbyLoads];
    if (myLoad && !list.some((item) => item.id === myLoad.id)) {
      list.unshift(myLoad);
    }
    if (selectedLoad && !list.some((item) => item.id === selectedLoad.id)) {
      list.unshift(selectedLoad);
    }
    return list;
  }, [nearbyLoads, myLoad, selectedLoad]);

  const averageEfficiency = useMemo(
    () =>
      recommendedLoads.length
        ? recommendedLoads.reduce(
            (sum, load) => sum + load.efficiencyScore,
            0,
          ) / recommendedLoads.length
        : 0,
    [recommendedLoads],
  );

  const averageSafety = useMemo(
    () =>
      recommendedLoads.length
        ? recommendedLoads.reduce((sum, load) => sum + load.safetyScore, 0) /
          recommendedLoads.length
        : 0,
    [recommendedLoads],
  );

  const filteredCities = useMemo(() => {
    if (locationSearch.trim().length < 2) return [];
    return INDIA_CITIES.filter((city) =>
      city.name.toLowerCase().includes(locationSearch.toLowerCase()),
    ).slice(0, 10);
  }, [locationSearch]);

  const aiSuggestions = useMemo(() => {
    const notes: string[] = [];
    const highDemandZone = Object.entries(demandBuckets).sort(
      (a, b) => b[1] - a[1],
    )[0];
    if (highDemandZone) {
      const [lat, lng] = highDemandZone[0].split(":").map(Number);
      notes.push(
        `High freight demand detected near ${findClosestCity(lat, lng)}.`,
      );
    }
    if (recommendedLoads[0]) {
      const best = recommendedLoads[0];
      notes.push(
        `Top recommendation: ${best.cargoTypeLabel} with efficiency ${Math.round(best.efficiencyScore)}/100 and safety ${Math.round(best.safetyScore)}/100.`,
      );
      if (best.safetyScore >= 70) {
        notes.push(
          "Recommended route avoids heavy traffic and major accident hotspots.",
        );
      }
    }
    if (mlPrediction !== null) {
      notes.push(
        `ML profit estimate for the selected route: ₹${Math.round(mlPrediction).toLocaleString("en-IN")}.`,
      );
    }
    if (!myLoad && returnTripLoads.length > 0) {
      notes.push(
        `${returnTripLoads.length} return trip opportunit${returnTripLoads.length > 1 ? "ies" : "y"} detected near your last drop location to reduce empty running.`,
      );
    }
    if (!notes.length)
      notes.push(
        "Continue live tracking to unlock higher confidence AI route suggestions.",
      );
    return notes;
  }, [demandBuckets, recommendedLoads, myLoad, returnTripLoads, mlPrediction]);

  const cargoTypeDistribution = useMemo(() => {
    const grouped = history.reduce(
      (acc, load) => {
        const key = load.cargo_type || "Mixed Freight";
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
    return Object.entries(grouped)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [history]);

  const deliveriesPerWeek = useMemo(() => {
    return Array.from({ length: 7 }).map((_, index) => {
      const current = new Date();
      current.setDate(current.getDate() - (6 - index));
      const start = new Date(current);
      start.setHours(0, 0, 0, 0);
      const end = new Date(current);
      end.setHours(23, 59, 59, 999);
      const value = history.filter((load) => {
        const created = new Date(load.created_at).getTime();
        return created >= start.getTime() && created <= end.getTime();
      }).length;
      return { label: getWeekdayLabel(current), value };
    });
  }, [history]);

  const routeSafetyByLoad = useMemo(() => {
    return recommendedLoads.slice(0, 6).map((load) => ({
      label: `#${load.id.slice(0, 5)}`,
      value: toFinite(load.safetyScore),
    }));
  }, [recommendedLoads]);

  const acceptedRecommendations = acceptedRecommendationIds.length;

  const heatZones = useMemo(() => {
    const zones = history.reduce(
      (acc, load) => {
        const zone =
          load.drop_city ||
          `${load.drop_lat.toFixed(2)}, ${load.drop_lng.toFixed(2)}`;
        if (!acc[zone]) {
          acc[zone] = { zone, trips: 0, totalLat: 0, totalLng: 0 };
        }
        acc[zone].trips += 1;
        acc[zone].totalLat += load.drop_lat;
        acc[zone].totalLng += load.drop_lng;
        return acc;
      },
      {} as Record<
        string,
        { zone: string; trips: number; totalLat: number; totalLng: number }
      >,
    );
    return Object.values(zones)
      .map((item) => ({
        zone: item.zone,
        trips: item.trips,
        center: [item.totalLat / item.trips, item.totalLng / item.trips] as [
          number,
          number,
        ],
      }))
      .sort((a, b) => b.trips - a.trips)
      .slice(0, 8);
  }, [history]);

  useEffect(() => {
    const ids = nearbyLoads.map((load) => load.id);
    const newIds = ids.filter((id) => !nearbyLoadIdsRef.current.includes(id));
    if (nearbyLoadIdsRef.current.length > 0 && newIds.length > 0) {
      addNotification(
        "New load near your location",
        `${newIds.length} new nearby load${newIds.length > 1 ? "s" : ""} detected by AI.`,
        "info",
      );
    }
    nearbyLoadIdsRef.current = ids;
  }, [nearbyLoads]);

  useEffect(() => {
    const ids = returnTripLoads.map((item) => item.id);
    const newIds = ids.filter((id) => !returnTripIdsRef.current.includes(id));
    if (returnTripIdsRef.current.length > 0 && newIds.length > 0) {
      addNotification(
        "Return trip opportunities",
        `${newIds.length} optimized return load${newIds.length > 1 ? "s" : ""} available near your last drop location.`,
        "warning",
      );
    }
    returnTripIdsRef.current = ids;
  }, [returnTripLoads]);

  useEffect(() => {
    const assignedAvailable = assignedLoads.filter(
      (load) => load.status === "available",
    );
    const ids = assignedAvailable.map((load) => load.id);
    const newLoads = assignedAvailable.filter(
      (load) => !assignedAvailableIdsRef.current.includes(load.id),
    );

    if (assignedAvailableIdsRef.current.length === 0 && ids.length > 0) {
      addNotification(
        "Assigned loads ready",
        `You have ${ids.length} assigned load${ids.length > 1 ? "s" : ""} available for action.`,
        "info",
      );
    } else if (newLoads.length > 0) {
      const firstLoad = newLoads[0];
      const shipperName =
        shipperInsights[firstLoad.shipper_id]?.companyName || "Shipper";
      addNotification(
        "New assigned load",
        `You have a new assigned load from ${shipperName}.`,
        "info",
      );
      toast(`New assigned load from ${shipperName}.`, "info");
    }

    assignedAvailableIdsRef.current = ids;
  }, [assignedLoads, shipperInsights, toast]);

  useEffect(() => {
    const currentIds = assignedLoads.map((load) => load.id);
    const removedIds = assignedLoadIdsRef.current.filter(
      (id) => !currentIds.includes(id),
    );
    const deliveredIds = new Set(history.map((item) => item.id));
    const cancelledIds = removedIds.filter((id) => !deliveredIds.has(id));

    if (assignedLoadIdsRef.current.length > 0 && cancelledIds.length > 0) {
      addNotification(
        "Load cancelled by shipper",
        `${cancelledIds.length} assigned load${cancelledIds.length > 1 ? "s were" : " was"} cancelled by shipper.`,
        "warning",
      );
      toast(
        `${cancelledIds.length} assigned load${cancelledIds.length > 1 ? "s" : ""} cancelled by shipper.`,
        "info",
      );
    }

    assignedLoadIdsRef.current = currentIds;
  }, [assignedLoads, history, toast]);

  useEffect(() => {
    if (
      myLoad &&
      lastStatusRef.current &&
      myLoad.status !== lastStatusRef.current
    ) {
      if (myLoad.status === "in_transit") {
        addNotification(
          "Delivery in progress",
          "Route execution started. Safety overlays are active.",
          "success",
        );
      }
    }

    if (!myLoad && lastStatusRef.current === "in_transit") {
      addNotification(
        "Delivery completed",
        "AI return trip optimizer is now searching loads near your drop location.",
        "success",
      );
    }

    lastStatusRef.current = myLoad?.status || null;
  }, [myLoad]);

  function canAcceptLoad(load: Load | DriverLoadCard) {
    if (load.status !== "available" || load.driver_id !== null) return false;
    if (!myLoad) return true;
    return myLoad.id === load.id;
  }

  async function acceptLoad(load: Load | DriverLoadCard, source: LoadSource) {
    if (!canAcceptLoad(load)) {
      toast("This load is not available for acceptance.", "error");
      return;
    }

    setAccepting(true);
    const { error } = await supabase.rpc("accept_available_load", {
      p_load_id: load.id,
    });

    if (error) {
      toast(`Failed to accept load: ${error.message}`, "error");
      console.error(error);
    } else {
      toast("Load accepted successfully.", "success");
      speakFeedback({
        en: "Load accepted successfully.",
        hi: "लोड सफलतापूर्वक स्वीकार किया गया।",
        te: "లోడ్ విజయవంతంగా ఆమోదించబడింది.",
      });
      const cargoLabel =
        "cargoTypeLabel" in load
          ? load.cargoTypeLabel
          : load.cargo_type || "Load";
      addNotification(
        "Load accepted",
        `${cargoLabel} moved to active load panel.`,
        "success",
      );
      if (source === "recommended") {
        setAcceptedRecommendationIds((items) =>
          items.includes(load.id) ? items : [...items, load.id],
        );
      }
      setSelectedLoad(
        enrichedLoads.find((item) => item.id === load.id) || null,
      );
      setActiveTab("active");
      await fetchLoads();
    }
    setAccepting(false);
  }

  async function markLoadDelivered(loadId: string) {
    setProcessingLifecycle(true);
    let error: { message: string } | null = null;

    const { error: deliveryError } = await supabase.rpc("deliver_own_load", {
      p_load_id: loadId,
    });
    error = deliveryError;

    if (error) {
      toast(`Failed to update load status: ${error.message}`, "error");
      console.error(error);
    } else {
      toast("Load marked as delivered!", "success");
      speakFeedback({
        en: "Load marked as delivered.",
        hi: "लोड को डिलीवर के रूप में मार्क किया गया।",
        te: "లోడ్ డెలివర్డ్‌గా గుర్తించబడింది.",
      });
      addNotification(
        "Load delivered",
        "Delivery status updated successfully.",
        "success",
      );
      await fetchLoads();
    }
    setProcessingLifecycle(false);
  }

  async function startTrip(loadId: string) {
    setProcessingLifecycle(true);
    const { error } = await supabase.rpc("start_own_load", {
      p_load_id: loadId,
    });

    if (error) {
      toast(`Failed to start trip: ${error.message}`, "error");
      console.error(error);
    } else {
      toast("Trip started successfully.", "success");
      speakFeedback({
        en: "Trip started successfully.",
        hi: "यात्रा सफलतापूर्वक शुरू हो गई है।",
        te: "ప్రయాణం విజయవంతంగా ప్రారంభమైంది.",
      });
      addNotification(
        "Trip started",
        "Load moved to in_transit status.",
        "success",
      );
      await fetchLoads();
    }

    setProcessingLifecycle(false);
  }

  async function cancelActiveLoad() {
    if (!myLoad) return;

    setProcessingLifecycle(true);
    const { error } = await supabase.rpc("release_own_assigned_load", {
      p_load_id: myLoad.id,
    });

    if (error) {
      toast(`Failed to cancel load: ${error.message}`, "error");
      console.error(error);
      setProcessingLifecycle(false);
      return;
    }

    toast("Load cancelled.", "success");
    speakFeedback({
      en: "Load cancelled successfully.",
      hi: "लोड सफलतापूर्वक रद्द किया गया।",
      te: "లోడ్ విజయవంతంగా రద్దు చేయబడింది.",
    });
    addNotification(
      "Load cancelled",
      "The load has been released back to available status.",
      "warning",
    );
    await fetchLoads();
    setProcessingLifecycle(false);
  }

  function startPickup() {
    if (!myLoad) return;
    const card = enrichedLoads.find((item) => item.id === myLoad.id) || null;
    setSelectedLoad(card || selectedLoad);
    setActiveTab("map");
    addNotification(
      "Pickup reminder",
      `Navigate to ${myLoad.pickup_city || "pickup point"}. AI route overlays are available in map view.`,
      "info",
    );
  }

  function handleVoiceCommand(command: string) {
    const normalized = command.toLowerCase().trim();

    const includesAny = (phrases: string[]) =>
      phrases.some((phrase) => normalized.includes(phrase));

    if (
      includesAny([
        "go to dashboard",
        "open dashboard",
        "dashboard",
        "डैशबोर्ड",
        "డాష్‌బోర్డ్",
      ])
    ) {
      toast("Navigating to dashboard.", "success");
      speakThenRun(
        {
          en: "Yes, navigating to your dashboard",
          hi: "हाँ, आपका डैशबोर्ड खोल रहा हूँ",
          te: "సరే, డాష్‌బోర్డ్ కు వెళ్తున్నాం",
        },
        () => setActiveTab("dashboard"),
      );
      return;
    }

    if (
      includesAny([
        "nearby",
        "nearby load",
        "show nearby loads",
        "nearby loads",
        "near by",
        "पास",
        "पास के लोड",
        "नज़दीकी लोड",
        "సమీప",
        "దగ్గర",
        "సమీప లోడ్లు",
        "లోడ్లు చూపించు",
      ])
    ) {
      toast("Opening nearby loads.", "success");
      speakThenRun(
        {
          en: "Showing nearby loads",
          hi: "पास के लोड दिखा रहा हूँ",
          te: "నికటంలోని లోడ్స్ చూపిస్తున్నాం",
        },
        fetchNearbyLoads,
      );
      return;
    }

    if (
      includesAny([
        "assign load",
        "assign this load",
        "लोड असाइन",
        "లోడ్ అసైన్",
      ])
    ) {
      if (selectedLoad && canAcceptLoad(selectedLoad)) {
        const source: LoadSource =
          activeTab === "recommended" ? "recommended" : "nearby";
        toast("Assigning selected load.", "success");
        speakThenRun(
          {
            en: "Load assigned successfully",
            hi: "लोड सफलतापूर्वक असाइन किया गया",
            te: "లోడ్ విజయవంతంగా కేటాయించబడింది",
          },
          () => {
            void acceptLoad(selectedLoad, source);
          },
        );
      } else {
        toast("Select a nearby or recommended load first.", "info");
        speakFeedback({
          en: "Please select a load first.",
          hi: "कृपया पहले एक लोड चुनें।",
          te: "దయచేసి ముందుగా ఒక లోడ్ ఎంచుకోండి.",
        });
      }
      return;
    }

    if (
      includesAny([
        "recommended",
        "recommend",
        "suggested",
        "सुझाए गए",
        "रिकमेंडेड",
        "రికమెండెడ్",
        "సూచించిన",
        "సిఫార్సు",
      ])
    ) {
      setActiveTab("recommended");
      toast("Opening recommended loads.", "success");
      speakFeedback({
        en: "Showing recommended loads.",
        hi: "सुझाए गए लोड दिखा रहा हूँ।",
        te: "సూచించిన లోడ్లు చూపిస్తున్నాను.",
      });
      return;
    }

    if (
      includesAny([
        "analytics",
        "performance",
        "विश्लेषण",
        "प्रदर्शन",
        "విశ్లేషణ",
        "పర్ఫార్మెన్స్",
      ])
    ) {
      setActiveTab("analytics");
      toast("Opening analytics.", "success");
      speakFeedback({
        en: "Opening analytics.",
        hi: "विश्लेषण पेज खोल रहा हूँ।",
        te: "అనలిటిక్స్ తెరవబడుతోంది.",
      });
      return;
    }

    if (
      includesAny([
        "map",
        "show map",
        "open map",
        "route",
        "मैप",
        "मैप खोलो",
        "रूट",
        "మ్యాప్",
        "పటం",
        "రూట్",
      ])
    ) {
      openMapView();
      toast("Opening map view.", "success");
      speakFeedback({
        en: "Opening map view.",
        hi: "मैप दृश्य खोल रहा हूँ।",
        te: "మ్యాప్ వీక్షణ తెరవబడుతోంది.",
      });
      return;
    }

    if (
      includesAny([
        "active",
        "assigned",
        "एक्टिव",
        "असाइन",
        "యాక్టివ్",
        "అసైన్",
      ])
    ) {
      setActiveTab("active");
      toast("Opening active loads.", "success");
      speakFeedback({
        en: "Opening active loads.",
        hi: "सक्रिय लोड खोल रहा हूँ।",
        te: "క్రియాశీల లోడ్లు తెరవబడుతున్నాయి.",
      });
      return;
    }

    toast(`Voice command received: ${command}`, "info");
  }

  function applyFallbackLocation(cityName: string) {
    const city = INDIA_CITIES.find((item) => item.name === cityName);
    if (!city) return;
    setDriverPos([city.lat, city.lng]);
    setDriverCity(city.name);
    setShowLocationFallback(false);
    setLocationError("");
    syncDriverLocation(city.lat, city.lng);
  }

  function renderHistory() {
    if (!history.length) {
      return (
        <div className="rounded-[1.75rem] border border-dashed border-zinc-200 dark:border-zinc-800 px-5 py-12 text-center text-sm text-[rgb(var(--muted))]">
          {t("noCompletedTrips")}
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {history.map((load) => (
          <article
            key={load.id}
            className="rounded-[1.6rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">
                  {shipperInsights[load.shipper_id]?.companyName || "Shipper"}
                </p>
                <p className="text-xs text-[rgb(var(--muted))] mt-1">
                  Load #{load.id.slice(0, 8)}
                </p>
                <p className="text-xs text-[rgb(var(--muted))] mt-1">
                  {new Date(load.created_at).toLocaleDateString("en-IN")}
                </p>
              </div>
              <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-100 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300">
                {t("delivered")}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3">
                <p className="text-xs text-[rgb(var(--muted))] mb-1">
                  {t("pickup")}
                </p>
                <p className="font-semibold text-sm">
                  {load.pickup_city ||
                    `${load.pickup_lat.toFixed(3)}, ${load.pickup_lng.toFixed(3)}`}
                </p>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3">
                <p className="text-xs text-[rgb(var(--muted))] mb-1">
                  {t("drop")}
                </p>
                <p className="font-semibold text-sm">
                  {load.drop_city ||
                    `${load.drop_lat.toFixed(3)}, ${load.drop_lng.toFixed(3)}`}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              {ratingsByLoad[load.id] ? (
                <span className="text-[rgb(var(--muted))]">
                  {t("ratingLabel")} {ratingsByLoad[load.id].rating}/5
                  {ratingsByLoad[load.id].comment
                    ? ` • ${ratingsByLoad[load.id].comment}`
                    : ""}
                </span>
              ) : (
                <span className="text-[rgb(var(--muted))]">
                  {t("noRatingSubmitted")}
                </span>
              )}
            </div>
          </article>
        ))}
      </div>
    );
  }

  function renderHelp() {
    return (
      <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5">
        <h2 className="font-display text-xl font-bold">
          {t("helpAndSupport")}
        </h2>
        <p className="text-sm text-[rgb(var(--muted))] mt-1">
          {t("helpSubtitle")}
        </p>
        <div className="mt-6 rounded-[1.5rem] bg-gradient-to-br from-brand-500 to-cyan-500 text-white px-5 py-6 max-w-xl">
          <p className="text-sm uppercase tracking-[0.28em] text-cyan-100">
            {t("logisticsSupport24")}
          </p>
          <p className="font-display text-3xl font-bold mt-3">
            {t("logisticsSupportPhone")}
          </p>
          <p className="text-sm text-cyan-100 mt-3">
            {t("contactDispatchSupport")}
          </p>
        </div>
      </section>
    );
  }

  const dashboardContent = (
    <div className="space-y-5">
      <DriverStatsCards
        activeLoadCount={myLoad ? 1 : 0}
        totalDeliveries={history.length}
        driverRating={ratingSummary.avg}
        loadEfficiencyScore={averageEfficiency}
        routeSafetyScore={averageSafety}
        trends={{
          active: myLoad
            ? "AI route monitoring active"
            : "Ready for assignment",
          deliveries: `${history.length} completed lifecycle deliveries`,
          rating: `${ratingSummary.count} rating${ratingSummary.count === 1 ? "" : "s"} received`,
          efficiency: `${recommendedLoads.length} loads scored by AI engine`,
          safety: `Traffic + accident risk weighted`,
        }}
      />

      <AIAdvisor
        suggestions={
          mlLoading
            ? ["Loading live ML route profit estimate..."]
            : aiSuggestions
        }
      />

      <div className="grid grid-cols-1 2xl:grid-cols-[1.45fr_0.95fr] gap-5">
        <NearbyLoads
          loads={nearbyLoads.slice(0, 6)}
          selectedLoadId={selectedLoad?.id}
          onViewDetails={(load) => {
            setSelectedLoad(load);
            setActiveTab("map");
          }}
          onAcceptLoad={(load) => acceptLoad(load, "nearby")}
          accepting={accepting}
          hasActiveLoad={Boolean(myLoad)}
          canAcceptLoad={canAcceptLoad}
          shipperInsights={shipperInsights}
        />
        <ActiveLoadPanel
          load={myLoad}
          shipperProfile={shipperProfile}
          onAcceptLoad={() => myLoad && acceptLoad(myLoad, "nearby")}
          onStartTrip={() => myLoad && startTrip(myLoad.id)}
          onCancelLoad={cancelActiveLoad}
          onMarkDelivered={() => myLoad && markLoadDelivered(myLoad.id)}
          processing={processingLifecycle}
        />
      </div>

      <DriverMapPanel
        loads={driverMapLoads}
        selectedLoad={selectedLoad || myLoad}
        shipperProfile={shipperProfile}
        predictedDeliveryHours={predictedDeliveryHours}
        routeDistanceKm={
          (selectedLoad || myLoad)
            ? mlRouteDistances[(selectedLoad || myLoad)!.id]
            : undefined
        }
        onSelectLoad={(load) => {
          const selected = enrichedLoads.find((item) => item.id === load.id);
          if (selected) {
            setSelectedLoad(selected);
          } else if (myLoad?.id === load.id) {
            setSelectedLoad(load as DriverLoadCard);
          }
        }}
        driverPosition={driverPos}
        highlightedLoadIds={returnTripLoads.map((load) => load.id)}
        workHeatZones={heatZones}
        routeGeometry={
          (selectedLoad || myLoad)
            ? mlRouteGeometry[(selectedLoad || myLoad)!.id]
            : undefined
        }
      />

      <div className="grid grid-cols-1 2xl:grid-cols-[1.2fr_0.8fr] gap-5">
        <RecommendedLoads
          loads={recommendedLoads}
          onViewDetails={(load) => {
            setSelectedLoad(load);
            setActiveTab("map");
          }}
          onAcceptLoad={(load) => acceptLoad(load, "recommended")}
          accepting={accepting}
          hasActiveLoad={Boolean(myLoad)}
        />
        <NearbyLoads
          title={t("returnTripOpportunities")}
          loads={returnTripLoads}
          selectedLoadId={selectedLoad?.id}
          onViewDetails={(load) => {
            setSelectedLoad(load);
            setActiveTab("map");
          }}
          onAcceptLoad={(load) => acceptLoad(load, "return")}
          accepting={accepting}
          hasActiveLoad={Boolean(myLoad)}
          canAcceptLoad={canAcceptLoad}
          shipperInsights={shipperInsights}
          emptyMessage={t("returnTripEmptyMsg")}
        />
      </div>

      {renderHelp()}
    </div>
  );

  return (
    <>
      <div className="min-h-screen bg-[rgb(var(--bg))] flex overflow-hidden">
        <Sidebar
          profile={profile}
          activeTab={activeTab}
          tabs={tabs}
          onTabChange={(tab) => setActiveTab(tab as DriverTab)}
          onLogout={onLogout}
          darkToggle={<DarkToggle dark={dark} toggle={toggle} />}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <Navbar
            title={t("aiLogisticsDashboard")}
            subtitle={t("aiLogisticsSubtitle")}
            locationLabel={driverCity || "Waiting for live location"}
            onMenuToggle={() => setSidebarOpen(true)}
            notifications={notifications}
            onMarkAllRead={() =>
              setNotifications((items) =>
                items.map((item) => ({ ...item, unread: false })),
              )
            }
            onNotificationsOpen={() => setActiveTab("notifications")}
            onVoiceCommand={handleVoiceCommand}
            onVoiceUnavailable={() =>
              toast("Voice assistant is not supported in this browser.", "info")
            }
            trackingActive={locationTrackingActive}
            themeToggle={<DarkToggle dark={dark} toggle={toggle} />}
          />

          <main className="flex-1 overflow-y-auto px-4 md:px-6 pb-6">
            <div className="py-5 space-y-5">
              {locationError ? (
                <div className="rounded-[1.5rem] border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-900/10 px-4 py-4 text-sm text-amber-800 dark:text-amber-200 flex items-center justify-between gap-4">
                  <span>{locationError}</span>
                  <button
                    type="button"
                    className="px-3 py-2 rounded-xl bg-white/80 dark:bg-zinc-900/80 text-xs font-semibold"
                    onClick={() => setShowLocationFallback(true)}
                  >
                    {t("setFallbackLocation")}
                  </button>
                </div>
              ) : null}

              <section className="rounded-[1.5rem] border border-white/20 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-4 py-4">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold inline-flex items-center gap-2">
                      <Languages className="w-4 h-4" />
                      Voice Assistant
                    </p>
                    <p className="text-xs text-[rgb(var(--muted))] mt-1">
                      Supports English / हिंदी / తెలుగు
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
                      value={voiceLanguage}
                      onChange={(event) =>
                        setVoiceLanguage(event.target.value as VoiceLanguage)
                      }
                    >
                      <option value="en-US">English</option>
                      <option value="hi-IN">Hindi</option>
                      <option value="te-IN">Telugu</option>
                    </select>
                    <select
                      className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
                      value={voiceGender}
                      onChange={(event) =>
                        setVoiceGender(event.target.value as VoiceGender)
                      }
                    >
                      <option value="female">Female Voice</option>
                      <option value="male">Male Voice</option>
                    </select>
                    <button
                      type="button"
                      className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 ${listening ? "bg-rose-500 text-white" : "bg-brand-500 hover:bg-brand-600 text-white"}`}
                      onClick={startVoiceListening}
                      disabled={!browserSupportsSpeechRecognition}
                    >
                      <Mic className="w-4 h-4" />
                      Start Listening
                    </button>
                    <button
                      type="button"
                      className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-2"
                      onClick={() => SpeechRecognition.stopListening()}
                    >
                      <MicOff className="w-4 h-4" />
                      Stop
                    </button>
                    <button
                      type="button"
                      className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold"
                      onClick={executeVoiceCommandFromTranscript}
                      disabled={!transcript.trim()}
                    >
                      Execute Command
                    </button>
                    <button
                      type="button"
                      className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
                      onClick={() => resetTranscript()}
                      disabled={!transcript.trim()}
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 ${debugRealtime ? "bg-amber-500 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}
                      onClick={() => setDebugRealtime((value) => !value)}
                    >
                      <Bug className="w-4 h-4" />
                      Debug {debugRealtime ? "On" : "Off"}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[rgb(var(--muted))] mt-3 break-words">
                  Transcript: {transcript || "(listening output appears here)"}
                </p>
                {!browserSupportsSpeechRecognition ? (
                  <p className="text-xs text-rose-500 mt-2">
                    Your browser does not support voice recognition.
                  </p>
                ) : null}
              </section>

              {loading ? (
                <div className="h-[60vh] flex items-center justify-center">
                  <Spinner size="lg" />
                </div>
              ) : (
                <>
                  {activeTab === "dashboard" && dashboardContent}

                  {activeTab === "nearby" && (
                    <NearbyLoads
                      loads={nearbyLoads}
                      selectedLoadId={selectedLoad?.id}
                      onViewDetails={(load) => setSelectedLoad(load)}
                      onAcceptLoad={(load) => acceptLoad(load, "nearby")}
                      accepting={accepting}
                      hasActiveLoad={Boolean(myLoad)}
                      canAcceptLoad={canAcceptLoad}
                      shipperInsights={shipperInsights}
                    />
                  )}

                  {activeTab === "recommended" && (
                    <RecommendedLoads
                      loads={recommendedLoads}
                      onViewDetails={(load) => {
                        setSelectedLoad(load);
                        setActiveTab("map");
                      }}
                      onAcceptLoad={(load) => acceptLoad(load, "recommended")}
                      accepting={accepting}
                      hasActiveLoad={Boolean(myLoad)}
                    />
                  )}

                  {activeTab === "active" && (
                    <div className="space-y-5">
                      {assignedLoads.length > 0 ? (
                        <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5">
                          <div className="flex items-center justify-between mb-4">
                            <h2 className="font-display text-xl font-bold">
                              Assigned Loads
                            </h2>
                            <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-900/20 text-brand-600 dark:text-brand-400">
                              {assignedLoads.length}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                            {assignedLoads.map((load) => (
                              <article
                                key={load.id}
                                className="rounded-[1.35rem] border border-zinc-200 dark:border-zinc-800 px-4 py-4 bg-white/70 dark:bg-zinc-900/70"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <p className="text-sm font-semibold">
                                    Load #{load.id.slice(0, 8)}
                                  </p>
                                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 capitalize">
                                    {load.status.replace("_", " ")}
                                  </span>
                                </div>
                                <p className="text-xs text-[rgb(var(--muted))] mt-2">
                                  {(load.pickup_city ||
                                    `${load.pickup_lat.toFixed(3)}, ${load.pickup_lng.toFixed(3)}`) +
                                    " → " +
                                    (load.drop_city ||
                                      `${load.drop_lat.toFixed(3)}, ${load.drop_lng.toFixed(3)}`)}
                                </p>
                                <p className="text-xs text-[rgb(var(--muted))] mt-1">
                                  Weight: {load.cargo_weight || "N/A"} tons
                                </p>
                                <p className="text-xs text-[rgb(var(--muted))] mt-1">
                                  Shipper:{" "}
                                  {shipperInsights[load.shipper_id]
                                    ?.companyName || "Shipper"}
                                </p>
                                <p className="text-xs text-[rgb(var(--muted))] mt-1">
                                  Phone:{" "}
                                  {shipperInsights[load.shipper_id]?.phone ||
                                    "N/A"}
                                </p>
                                <div className="mt-3 flex items-center gap-2">
                                  <button
                                    type="button"
                                    className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
                                    onClick={() =>
                                      setSelectedLoad(
                                        enrichedLoads.find(
                                          (item) => item.id === load.id,
                                        ) || null,
                                      )
                                    }
                                  >
                                    View
                                  </button>
                                  {load.status === "assigned" ? (
                                    <button
                                      type="button"
                                      className="px-3 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold"
                                      disabled={accepting}
                                      onClick={() => acceptLoad(load, "nearby")}
                                    >
                                      Accept Load
                                    </button>
                                  ) : load.status === "in_transit" ? (
                                    <button
                                      type="button"
                                      className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold"
                                      disabled={processingLifecycle}
                                      onClick={() => markLoadDelivered(load.id)}
                                    >
                                      Mark as Delivered
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="px-3 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold"
                                      disabled={processingLifecycle}
                                      onClick={() => startTrip(load.id)}
                                    >
                                      Start Trip
                                    </button>
                                  )}
                                </div>
                              </article>
                            ))}
                          </div>
                        </section>
                      ) : null}

                      <ActiveLoadPanel
                        load={myLoad}
                        shipperProfile={shipperProfile}
                        onAcceptLoad={() =>
                          myLoad && acceptLoad(myLoad, "nearby")
                        }
                        onStartTrip={() => myLoad && startTrip(myLoad.id)}
                        onCancelLoad={cancelActiveLoad}
                        onMarkDelivered={() =>
                          myLoad && markLoadDelivered(myLoad.id)
                        }
                        processing={processingLifecycle}
                      />
                      <DriverMapPanel
                        loads={myLoad ? [myLoad] : nearbyLoads}
                        selectedLoad={myLoad}
                        onSelectLoad={(load) => {
                          const selected = enrichedLoads.find(
                            (item) => item.id === load.id,
                          );
                          if (selected) setSelectedLoad(selected);
                        }}
                        driverPosition={driverPos}
                        shipperProfile={shipperProfile}
                        predictedDeliveryHours={predictedDeliveryHours}
                        routeDistanceKm={myLoad ? mlRouteDistances[myLoad.id] : undefined}
                        workHeatZones={heatZones}
                        routeGeometry={myLoad ? mlRouteGeometry[myLoad.id] : undefined}
                      />
                    </div>
                  )}

                  {activeTab === "notifications" && (
                    <NotificationsPagePanel
                      title="Driver Notifications"
                      notifications={notifications}
                      onMarkAllRead={() =>
                        setNotifications((items) =>
                          items.map((item) => ({ ...item, unread: false })),
                        )
                      }
                    />
                  )}

                  {activeTab === "history" && renderHistory()}

                  {activeTab === "map" && (
                    <DriverMapPanel
                      loads={driverMapLoads}
                      selectedLoad={selectedLoad || myLoad}
                      shipperProfile={shipperProfile}
                      predictedDeliveryHours={predictedDeliveryHours}
                      routeDistanceKm={
                        (selectedLoad || myLoad)
                          ? mlRouteDistances[(selectedLoad || myLoad)!.id]
                          : undefined
                      }
                      onSelectLoad={(load) => {
                        const selected = enrichedLoads.find(
                          (item) => item.id === load.id,
                        );
                        if (selected) {
                          setSelectedLoad(selected);
                        } else if (myLoad?.id === load.id) {
                          setSelectedLoad(load as DriverLoadCard);
                        }
                      }}
                      driverPosition={driverPos}
                      highlightedLoadIds={returnTripLoads.map(
                        (load) => load.id,
                      )}
                      workHeatZones={heatZones}
                      routeGeometry={
                        (selectedLoad || myLoad)
                          ? mlRouteGeometry[(selectedLoad || myLoad)!.id]
                          : undefined
                      }
                    />
                  )}

                  {activeTab === "analytics" && (
                    <DriverAnalytics
                      cargoTypeDistribution={cargoTypeDistribution}
                      deliveriesPerWeek={deliveriesPerWeek}
                      routeSafetyByLoad={routeSafetyByLoad}
                      acceptedLoads={acceptedRecommendations}
                      totalRecommendations={Math.max(
                        recommendedLoads.length,
                        1,
                      )}
                    />
                  )}

                  {activeTab === "profile" && (
                    <div className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5">
                      <ProfilePage
                        profile={profile}
                        onUpdate={onProfileUpdate}
                      />
                    </div>
                  )}

                  {activeTab === "help" && renderHelp()}
                </>
              )}
            </div>
          </main>
        </div>

        <ToastContainer toasts={toasts} remove={removeToast} />
      </div>

      {showLocationFallback ? (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-2xl shadow-2xl shadow-black/20 px-6 py-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-2xl font-bold">
                  Set fallback location
                </h2>
                <p className="text-sm text-[rgb(var(--muted))] mt-1">
                  Use this only if browser GPS is blocked.
                </p>
              </div>
              <button
                type="button"
                className="text-sm font-semibold text-[rgb(var(--muted))]"
                onClick={() => setShowLocationFallback(false)}
              >
                Close
              </button>
            </div>
            <input
              type="text"
              value={locationSearch}
              onChange={(event) => setLocationSearch(event.target.value)}
              placeholder="Search city"
              className="input-field"
            />
            <div className="mt-4 max-h-72 overflow-y-auto space-y-2">
              {filteredCities.map((city) => (
                <button
                  key={city.name}
                  type="button"
                  onClick={() => applyFallbackLocation(city.name)}
                  className="w-full text-left px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <p className="font-semibold">{city.name}</p>
                  <p className="text-xs text-[rgb(var(--muted))] mt-1">
                    {city.lat.toFixed(3)}, {city.lng.toFixed(3)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
