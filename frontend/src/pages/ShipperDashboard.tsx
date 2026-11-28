import React, { useState, useEffect, useRef } from "react";
import {
  supabase,
  DriverCandidate,
  Load,
  ProfileRatingSummary,
  Rating,
  UserProfile,
  LOAD_SAFE_COLUMNS,
} from "../lib/supabase";
import { Sidebar } from "../components/Sidebar";
import { MapView } from "../components/MapView";
import { Spinner } from "../components/Spinner";
import { DarkToggle } from "../components/DarkToggle";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "../components/ToastContainer";
import { ProfilePage } from "./ProfilePage";
import { useTranslation } from "react-i18next";
import { DriverRecruitmentCard } from "../components/DriverRecruitmentCard";
import { Bug, Languages, Mic, MicOff } from "lucide-react";
import {
  NotificationBell,
  NotificationItem,
} from "../components/NotificationBell";
import { NotificationsPagePanel } from "../components/NotificationsPagePanel";
import SpeechRecognition, {
  useSpeechRecognition,
} from "react-speech-recognition";

interface Props {
  profile: UserProfile;
  onLogout: () => void;
  onProfileUpdate: () => void;
}

type VoiceLanguage = "en-US" | "hi-IN" | "te-IN";
type VoiceGender = "female" | "male";

const TABS = [
  { id: "post", label: "Post Load", icon: "📦" },
  { id: "active", label: "Active Loads", icon: "🚛" },
  { id: "recruit", label: "Recruit Drivers", icon: "🧑‍✈️" },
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
import { LOAD_RATE_PER_KM } from "../lib/mlApi";

export function ShipperDashboard({
  profile,
  onLogout,
  onProfileUpdate,
}: Props & { onProfileUpdate: () => void }) {
  const { dark, toggle } = useTheme();
  const { toasts, toast, removeToast } = useToast();
  const { t } = useTranslation();
  const {
    transcript,
    resetTranscript,
    browserSupportsSpeechRecognition,
    listening,
  } = useSpeechRecognition();

  const TABS = [
    { id: "post", label: t("postLoad"), icon: "📦" },
    { id: "active", label: t("activeLoads"), icon: "🚛" },
    { id: "notifications", label: t("notifications"), icon: "🔔" },
    { id: "recruit", label: "Recruit Drivers", icon: "🧑‍✈️" },
    { id: "track", label: t("track"), icon: "📍" },
    { id: "history", label: t("history"), icon: "📋" },
    { id: "profile", label: t("profile"), icon: "👤" },
  ];
  const [tab, setTab] = useState("post");

  // debug logging for tab changes
  useEffect(() => {
    if (tab === "profile")
      console.log("ShipperDashboard: profile tab activated");
  }, [tab]);
  const [loads, setLoads] = useState<Load[]>([]);
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>("en-US");
  const [voiceGender, setVoiceGender] = useState<VoiceGender>("female");
  const [debugVoice, setDebugVoice] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [selectedLoad, setSelectedLoad] = useState<Load | null>(null);
  const [loadingLoads, setLoadingLoads] = useState(true);
  const [posting, setPosting] = useState(false);
  const notificationDedupeKeysRef = useRef<string[]>([]);
  const processedRealtimeEventIdsRef = useRef<string[]>([]);
  const initialNotificationSeededRef = useRef(false);

  // Post form state
  const [pickupCity, setPickupCity] = useState("");
  const [dropCity, setDropCity] = useState("");
  const [cargoWeight, setCargoWeight] = useState("");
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
    const languagePrefix = voiceLanguage.split("-")[0].toLowerCase();
    const preferredVoice =
      voices.find(
        (voice) =>
          voice.lang.toLowerCase().startsWith(languagePrefix) &&
          voice.name.toLowerCase().includes(voiceGender),
      ) ||
      voices.find((voice) =>
        voice.lang.toLowerCase().startsWith(languagePrefix),
      ) ||
      voices[0];

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  function routeLabel(load: Partial<Load> | null | undefined) {
    if (!load) return "Route";
    const pickup =
      load.pickup_city ||
      (load.pickup_lat != null && load.pickup_lng != null
        ? `${Number(load.pickup_lat).toFixed(2)}, ${Number(load.pickup_lng).toFixed(2)}`
        : "Pickup");
    const drop =
      load.drop_city ||
      (load.drop_lat != null && load.drop_lng != null
        ? `${Number(load.drop_lat).toFixed(2)}, ${Number(load.drop_lng).toFixed(2)}`
        : "Drop");
    return `${pickup} → ${drop}`;
  }

  function speakThenRun(
    messages: { en: string; hi: string; te: string },
    action: () => void,
  ) {
    speakFeedback(messages);
    window.setTimeout(action, 250);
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

  function handleVoiceCommand(command: string) {
    const normalized = command.toLowerCase().trim();
    if (debugVoice) {
      console.log("[Shipper Voice Command]", command);
    }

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
        () => setTab("active"),
      );
      return;
    }

    if (
      includesAny([
        "show nearby loads",
        "nearby loads",
        "nearby load",
        "पास के लोड",
        "నికటంలోని లోడ్స్",
      ])
    ) {
      toast("Showing nearby loads.", "success");
      speakThenRun(
        {
          en: "Showing nearby loads",
          hi: "पास के लोड दिखा रहा हूँ",
          te: "నికటంలోని లోడ్స్ చూపిస్తున్నాం",
        },
        () => setTab("active"),
      );
      return;
    }

    if (
      includesAny([
        "assign load",
        "assign selected load",
        "लोड असाइन",
        "లోడ్ అసైన్",
      ])
    ) {
      if (assignModalDriver && assignModalLoadId) {
        toast("Assigning selected load.", "success");
        speakThenRun(
          {
            en: "Load assigned successfully",
            hi: "लोड सफलतापूर्वक असाइन किया गया",
            te: "లోడ్ విజయవంతంగా కేటాయించబడింది",
          },
          () => {
            void assignLoad(assignModalDriver.id, assignModalLoadId);
          },
        );
      } else {
        toast("Select a driver and load before voice assignment.", "info");
        speakFeedback({
          en: "Please select a driver and a load first.",
          hi: "कृपया पहले ड्राइवर और लोड चुनें।",
          te: "దయచేసి ముందుగా డ్రైవర్ మరియు లోడ్ ఎంచుకోండి.",
        });
        setTab("recruit");
      }
      return;
    }

    if (includesAny(["post", "post load", "पोस्ट", "లోడ్ పోస్ట్"])) {
      speakThenRun(
        {
          en: "Opening post load.",
          hi: "पोस्ट लोड पेज खोल रहा हूँ।",
          te: "లోడ్ పోస్ట్ పేజీ తెరవబడుతోంది.",
        },
        () => setTab("post"),
      );
      return;
    }
    if (
      includesAny(["active", "active loads", "एक्टिव लोड", "యాక్టివ్ లోడ్లు"])
    ) {
      speakThenRun(
        {
          en: "Opening active loads.",
          hi: "सक्रिय लोड खोल रहा हूँ।",
          te: "క్రియాశీల లోడ్లు తెరవబడుతున్నాయి.",
        },
        () => setTab("active"),
      );
      return;
    }
    if (
      includesAny([
        "recruit",
        "recruit drivers",
        "ड्राइवर भर्ती",
        "డ్రైవర్ రిక్రూట్",
      ])
    ) {
      speakThenRun(
        {
          en: "Opening recruit drivers.",
          hi: "ड्राइवर भर्ती पेज खोल रहा हूँ।",
          te: "డ్రైవర్ల నియామక పేజీ తెరవబడుతోంది.",
        },
        () => setTab("recruit"),
      );
      return;
    }
    if (includesAny(["track", "map", "ट्रैक", "ట్రాక్", "మ్యాప్"])) {
      speakThenRun(
        {
          en: "Opening tracking map.",
          hi: "ट्रैकिंग मैप खोल रहा हूँ।",
          te: "ట్రాకింగ్ మ్యాప్ తెరవబడుతోంది.",
        },
        () => setTab("track"),
      );
      return;
    }
    if (includesAny(["history", "इतिहास", "చరిత్ర"])) {
      speakThenRun(
        {
          en: "Opening load history.",
          hi: "लोड हिस्ट्री खोल रहा हूँ।",
          te: "లోడ్ చరిత్ర తెరవబడుతోంది.",
        },
        () => setTab("history"),
      );
      return;
    }

    toast(`Voice command received: ${command}`, "info");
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

  useEffect(() => {
    const notificationChannel = supabase
      .channel(`shipper-load-notifications-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "loads",
          filter: `shipper_id=eq.${profile.id}`,
        },
        (payload: any) => {
          const row = payload.new || payload.old;
          const rowId = row?.id || "unknown";
          const eventId = `${payload.eventType}-${rowId}-${payload.new?.status || payload.old?.status || "na"}-${payload.new?.driver_id || payload.old?.driver_id || "none"}`;
          if (processedRealtimeEventIdsRef.current.includes(eventId)) return;

          processedRealtimeEventIdsRef.current = [
            ...processedRealtimeEventIdsRef.current.slice(-49),
            eventId,
          ];

          const oldStatus = String(payload.old?.status || "");
          const newStatus = String(payload.new?.status || "");
          const oldDriverId = payload.old?.driver_id as string | null;
          const newDriverId = payload.new?.driver_id as string | null;
          const route = routeLabel(row);

          if (
            payload.eventType === "UPDATE" &&
            oldStatus === "available" &&
            newStatus === "assigned" &&
            Boolean(newDriverId)
          ) {
            toast(`Load accepted by driver: ${route}`, "success");
            addNotification(
              "Load accepted",
              `Driver accepted load: ${route}`,
              "success",
              `accepted-${rowId}`,
            );
            speakFeedback({
              en: "Driver accepted your load.",
              hi: "ड्राइवर ने आपका लोड स्वीकार किया है।",
              te: "డ్రైవర్ మీ లోడ్‌ను ఆమోదించాడు.",
            });
            return;
          }

          if (payload.eventType === "UPDATE" && newStatus === "in_transit") {
            toast(`Load is now in transit: ${route}`, "info");
            addNotification(
              "Load in transit",
              route,
              "info",
              `in-transit-${rowId}`,
            );
            speakFeedback({
              en: "Your load is now in transit.",
              hi: "आपका लोड अब ट्रांजिट में है।",
              te: "మీ లోడ్ ఇప్పుడు ప్రయాణంలో ఉంది.",
            });
            return;
          }

          if (payload.eventType === "UPDATE" && newStatus === "delivered") {
            toast(`Load delivered: ${route}`, "success");
            addNotification(
              "Load delivered",
              route,
              "success",
              `delivered-${rowId}`,
            );
            speakFeedback({
              en: "Your load has been delivered.",
              hi: "आपका लोड डिलीवर हो गया है।",
              te: "మీ లోడ్ డెలివర్ అయింది.",
            });
            return;
          }

          const cancelledByDriver =
            payload.eventType === "UPDATE" &&
            Boolean(oldDriverId) &&
            !newDriverId &&
            oldStatus !== "delivered";

          if (cancelledByDriver) {
            toast(`Driver cancelled load assignment: ${route}`, "error");
            addNotification(
              "Load cancelled by driver",
              route,
              "warning",
              `cancelled-driver-${rowId}`,
            );
            speakFeedback({
              en: "Driver cancelled the assigned load.",
              hi: "ड्राइवर ने असाइन किया हुआ लोड रद्द कर दिया।",
              te: "డ్రైవర్ అసైన్ చేసిన లోడ్‌ను రద్దు చేశాడు.",
            });
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(notificationChannel);
    };
  }, [profile.id, toast, voiceLanguage, voiceGender]);

  useEffect(() => {
    if (initialNotificationSeededRef.current) return;
    if (loads.length === 0) return;

    const assignedCount = loads.filter(
      (load) => load.status === "assigned",
    ).length;
    const transitCount = loads.filter(
      (load) => load.status === "in_transit",
    ).length;
    const deliveredCount = loads.filter(
      (load) => load.status === "delivered",
    ).length;

    addNotification(
      "Load activity summary",
      `${assignedCount} assigned, ${transitCount} in transit, ${deliveredCount} delivered`,
      "info",
      `initial-shipper-load-summary-${profile.id}`,
    );

    initialNotificationSeededRef.current = true;
  }, [loads, profile.id]);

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
      .select(LOAD_SAFE_COLUMNS)
      .eq("shipper_id", profile.id)
      .order("created_at", { ascending: false });

    const loadsData = data || [];

    if (loadStatusHydratedRef.current) {
      const acceptedTransitions = loadsData.filter((load) => {
        const previous = loadStatusSnapshotRef.current[load.id];
        return (
          ((previous === "available" && load.status === "assigned") ||
            (previous === "assigned" && load.status === "available")) &&
          Boolean(load.driver_id)
        );
      });

      if (acceptedTransitions.length > 0) {
        const driverIds = Array.from(
          new Set(
            acceptedTransitions
              .map((item) => item.driver_id)
              .filter(Boolean) as string[],
          ),
        );
        const { data: drivers } = driverIds.length
          ? await supabase.rpc("get_assigned_driver_profiles", {
              p_driver_ids: driverIds,
            })
          : { data: [] as Array<{ id: string; full_name: string }> };
        const driverRows = (drivers || []) as Array<{
          id: string;
          full_name: string;
        }>;
        const names = new Map(
          driverRows.map((item) => [item.id, item.full_name]),
        );

        acceptedTransitions.forEach((load) => {
          const driverName =
            (load.driver_id && names.get(load.driver_id)) || "Driver";
          toast(
            `${driverName} accepted load #${load.id.slice(0, 8)}.`,
            "success",
          );
        });
      }
    }

    loadStatusSnapshotRef.current = Object.fromEntries(
      loadsData.map((load) => [load.id, load.status]),
    );
    loadStatusHydratedRef.current = true;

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

    let pickupCity: string | null = null;
    let dropCity: string | null = null;
    try {
      pickupCity = findClosestCity(pickupPoint[0], pickupPoint[1]);
      dropCity = findClosestCity(dropPoint[0], dropPoint[1]);
    } catch (e) {
      console.warn("City detection failed, proceeding without city names:", e);
    }

    const { error } = await supabase.rpc("create_own_load", {
      p_pickup_lat: pickupPoint[0],
      p_pickup_lng: pickupPoint[1],
      p_drop_lat: dropPoint[0],
      p_drop_lng: dropPoint[1],
      p_price: Number(
        (haversineDistance(pickupPoint, dropPoint) * LOAD_RATE_PER_KM).toFixed(2),
      ),
      p_cargo_weight: Number(cargoWeight),
      p_pickup_city: pickupCity,
      p_drop_city: dropCity,
    });
    if (error) {
      console.error("Database error:", error);
      const schemaMessage = error.message.toLowerCase();
      toast(
        schemaMessage.includes("cargo_weight") || schemaMessage.includes("schema cache")
          ? "Cargo weight column is missing. Run database/supabase-load-details-migration.sql in Supabase, then retry."
          : "Failed to post load: " + error.message,
        "error",
      );
    } else {
      toast("Load posted successfully!", "success");
      speakFeedback({
        en: "Load posted successfully.",
        hi: "लोड सफलतापूर्वक पोस्ट किया गया।",
        te: "లోడ్ విజయవంతంగా పోస్ట్ చేయబడింది.",
      });
      setPickupPoint(null);
      setDropPoint(null);
      setPickupCity("");
      setDropCity("");
      setCargoWeight("");
      setTab("active");
    }
    setPosting(false);
  }

  async function markDelivered(load: Load) {
    const { error } = await supabase.rpc("shipper_mark_own_load_delivered", {
      p_load_id: load.id,
    });
    if (error) toast("Failed to update: " + error.message, "error");
    else {
      toast("Marked as delivered!", "success");
      speakFeedback({
        en: "Load marked as delivered.",
        hi: "लोड को डिलीवर के रूप में मार्क किया गया।",
        te: "లోడ్ డెలివర్డ్‌గా గుర్తించబడింది.",
      });
    }
  }

  const activeLoads = loads.filter((l) =>
    ["available", "assigned", "in_transit"].includes(l.status),
  );
  const historyLoads = loads.filter((l) => l.status === "delivered");

  // cache driver profiles for assigned loads
  const [driverProfiles, setDriverProfiles] = useState<
    Record<string, UserProfile>
  >({});
  const [driverRatingsById, setDriverRatingsById] = useState<
    Record<string, number>
  >({});
  const trackedDriverIdsRef = useRef<string[]>([]);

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
  const [driverCandidates, setDriverCandidates] = useState<DriverCandidate[]>(
    [],
  );
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [driverSearch, setDriverSearch] = useState("");
  const [driverLocationFilter, setDriverLocationFilter] = useState("");
  const [driverTruckType, setDriverTruckType] = useState("");
  const [driverMinRating, setDriverMinRating] = useState(0);
  const [driverAvailability, setDriverAvailability] = useState("");
  const [selectedRecruitLoadId, setSelectedRecruitLoadId] = useState("");
  const [recruitingDriverId, setRecruitingDriverId] = useState<string | null>(
    null,
  );
  const [assignModalDriver, setAssignModalDriver] =
    useState<DriverCandidate | null>(null);
  const [assignModalLoadId, setAssignModalLoadId] = useState("");
  const loadStatusSnapshotRef = useRef<Record<string, Load["status"]>>({});
  const loadStatusHydratedRef = useRef(false);

  async function fetchDriver(id: string, refresh = false) {
    if (driverProfiles[id] && !refresh) return;
    const { data, error } = await supabase.rpc(
      "get_assigned_driver_profiles",
      { p_driver_ids: [id] },
    );
    if (error) {
      console.error("Unable to load assigned driver details:", error);
      return;
    }
    if (data?.[0]) setDriverProfiles((p) => ({ ...p, [id]: data[0] }));
  }

  async function fetchDriverRatings(driverIds: string[]) {
    if (driverIds.length === 0) {
      setDriverRatingsById({});
      return;
    }

    const { data, error } = await supabase.rpc(
      "get_profile_rating_summaries",
      { p_driver_ids: driverIds },
    );
    if (error) {
      toast("Failed to load driver rating summaries: " + error.message, "error");
      return;
    }

    const next: Record<string, number> = {};
    ((data || []) as ProfileRatingSummary[]).forEach((row) => {
      next[row.profile_id] = Number(row.average_rating);
    });
    driverIds.forEach((id) => {
      if (next[id] === undefined) next[id] = 0;
    });

    setDriverRatingsById(next);
  }

  function parseCapacityTonnes(value?: string | number | null) {
    if (value == null) return null;
    const match = String(value).match(/\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : null;
  }

  function truckRank(value?: string | null) {
    const normalized = String(value || "")
      .toLowerCase()
      .trim();
    if (normalized.includes("mini")) return 1;
    if (normalized.includes("medium")) return 2;
    if (normalized.includes("heavy") || normalized.includes("container"))
      return 3;
    return 2;
  }

  function canServeLoad(driver: DriverCandidate, load: Load | null) {
    if (!load) return true;

    if (load.required_vehicle_type) {
      if (
        truckRank(driver.truck_type) < truckRank(load.required_vehicle_type)
      ) {
        return false;
      }
    }

    const driverCapacity = parseCapacityTonnes(driver.truck_capacity);
    const loadWeight = parseCapacityTonnes(
      load.cargo_weight as string | number,
    );

    if (driverCapacity != null && loadWeight != null) {
      return driverCapacity >= loadWeight;
    }

    return true;
  }

  async function fetchRecruitDrivers() {
    setLoadingDrivers(true);

    const { data: usersData, error: usersError } = await supabase.rpc(
      "list_active_driver_candidates",
    );

    if (usersError) {
      toast("Failed to load drivers: " + usersError.message, "error");
      setDriverCandidates([]);
      setLoadingDrivers(false);
      return;
    }

    const driverIds = (usersData || []).map((row: any) => row.id);
    const { data: ratingsData, error: ratingsError } = driverIds.length
      ? await supabase.rpc("get_profile_rating_summaries", {
          p_driver_ids: driverIds,
        })
      : { data: [], error: null };
    if (ratingsError) {
      toast("Failed to load driver rating summaries: " + ratingsError.message, "error");
    }

    const ratingsMap = new Map<string, number>(
      ((ratingsData || []) as ProfileRatingSummary[]).map(
        (row): [string, number] => [
          row.profile_id,
          Number(row.average_rating),
        ],
      ),
    );

    const candidateRows = (usersData || []) as Array<{
      id: string;
      full_name: string | null;
      truck_type: string | null;
      truck_capacity: string | null;
      preferred_locations: string | null;
      availability_status: string;
    }>;
    const candidates: DriverCandidate[] = candidateRows.map((row) => {
      const averageRating = ratingsMap.get(row.id) || 0;

      return {
        id: row.id,
        full_name: row.full_name || "Unknown",
        phone: "",
        truck_type: row.truck_type || undefined,
        truck_capacity: row.truck_capacity || undefined,
        preferred_locations: row.preferred_locations || undefined,
        current_lat: undefined,
        current_lng: undefined,
        approval_status: "active",
        availability_status:
          row.availability_status === "online" ? "online" : "offline",
        rating: averageRating,
      };
    });

    setDriverCandidates(candidates.filter((item) => Boolean(item.id)));
    setLoadingDrivers(false);
  }

  function openAssignModal(driver: DriverCandidate) {
    if (recruitableLoads.length === 0) {
      toast("No available loads to assign right now.", "error");
      return;
    }

    setAssignModalDriver(driver);
    setAssignModalLoadId(selectedRecruitLoadId || recruitableLoads[0].id);
  }

  function closeAssignModal() {
    setAssignModalDriver(null);
    setAssignModalLoadId("");
  }

  function formatRecruitLoadOption(load: Load) {
    const weight = load.cargo_weight ? ` | ${load.cargo_weight} tons` : "";
    return `#${load.id.slice(0, 8)} • ${load.pickup_city || "Pickup"} → ${load.drop_city || "Drop"}${weight}`;
  }

  async function assignLoad(driverId: string, loadId: string) {
    if (!loadId) {
      toast("Select a load before assigning.", "error");
      return;
    }

    setRecruitingDriverId(driverId);

    const { error: assignError } = await supabase.rpc("invite_driver_to_load", {
      p_load_id: loadId,
      p_driver_id: driverId,
    });

    if (assignError) {
      toast("Failed to assign load: " + assignError.message, "error");
      setRecruitingDriverId(null);
      return;
    }

    const recruitedDriver = driverCandidates.find(
      (item) => item.id === driverId,
    );
    toast(
      `Invitation sent to ${recruitedDriver?.full_name || "selected driver"}. The load remains available until the driver accepts it.`,
      "success",
    );
    speakFeedback({
      en: "Driver invitation sent successfully.",
      hi: "ड्राइवर को आमंत्रण सफलतापूर्वक भेजा गया।",
      te: "డ్రైవర్ ఆహ్వానం విజయవంతంగా పంపబడింది.",
    });

    closeAssignModal();
    await fetchMyLoads();
    setRecruitingDriverId(null);
  }

  // Load profile details for history, but track live locations only for active loads.
  useEffect(() => {
    const driverIds = Array.from(
      new Set(
        [...activeLoads, ...historyLoads]
          .map((item) => item.driver_id)
          .filter(Boolean) as string[],
      ),
    );
    const activeDriverIds = Array.from(
      new Set(
        activeLoads
          .map((item) => item.driver_id)
          .filter(Boolean) as string[],
      ),
    );

    const activeDriverIdSet = new Set(activeDriverIds);
    const noLongerActiveDriverIds = trackedDriverIdsRef.current.filter(
      (id) => !activeDriverIdSet.has(id),
    );
    trackedDriverIdsRef.current = activeDriverIds;
    noLongerActiveDriverIds.forEach((id) => void fetchDriver(id, true));
    driverIds.forEach((id) => fetchDriver(id));
    fetchDriverRatings(driverIds);
  }, [activeLoads, historyLoads]);

  useEffect(() => {
    const refreshDriverLocations = () => {
      trackedDriverIdsRef.current.forEach((id) => void fetchDriver(id, true));
    };
    const timer = window.setInterval(refreshDriverLocations, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (tab === "recruit") {
      fetchRecruitDrivers();
    }
  }, [tab]);

  useEffect(() => {
    if (tab !== "track") return;
    if (selectedLoad) return;
    const firstTracked = activeLoads.find((item) => Boolean(item.driver_id));
    if (firstTracked) {
      setSelectedLoad(firstTracked);
    }
  }, [tab, selectedLoad, activeLoads]);

  async function cancelLoad(load: Load) {
    const { error } = await supabase.rpc("cancel_own_available_load", {
      p_load_id: load.id,
    });
    if (error) {
      toast("Failed to cancel load: " + error.message, "error");
    } else {
      toast("Load cancelled successfully!", "success");
      speakFeedback({
        en: "Load cancelled successfully.",
        hi: "लोड सफलतापूर्वक रद्द किया गया।",
        te: "లోడ్ విజయవంతంగా రద్దు చేయబడింది.",
      });
      await fetchMyLoads();
    }
  }

  const recruitableLoads = activeLoads.filter(
    (load) => load.status === "available" && !load.driver_id,
  );

  const selectedRecruitLoad =
    recruitableLoads.find((load) => load.id === selectedRecruitLoadId) || null;

  useEffect(() => {
    if (recruitableLoads.length === 0) {
      if (selectedRecruitLoadId) setSelectedRecruitLoadId("");
      return;
    }

    const hasSelected = recruitableLoads.some(
      (load) => load.id === selectedRecruitLoadId,
    );

    if (!hasSelected) {
      setSelectedRecruitLoadId(recruitableLoads[0].id);
    }
  }, [recruitableLoads, selectedRecruitLoadId]);

  const filteredRecruitDrivers = driverCandidates.filter((driver) => {
    const query = driverSearch.trim().toLowerCase();
    const locationText = String(driver.preferred_locations || "").toLowerCase();
    const truckText = String(driver.truck_type || "").toLowerCase();
    const nameText = String(driver.full_name || "").toLowerCase();

    const matchesSearch =
      !query ||
      nameText.includes(query) ||
      truckText.includes(query) ||
      locationText.includes(query);

    const matchesTruck =
      !driverTruckType || truckText.includes(driverTruckType.toLowerCase());

    const matchesLocation =
      !driverLocationFilter ||
      locationText.includes(driverLocationFilter.toLowerCase());

    const matchesRating = driver.rating >= Number(driverMinRating || 0);

    const matchesAvailability =
      !driverAvailability ||
      driver.availability_status.toLowerCase() ===
        driverAvailability.toLowerCase();

    const matchesCapacity = canServeLoad(driver, selectedRecruitLoad);

    return (
      matchesSearch &&
      matchesLocation &&
      matchesTruck &&
      matchesRating &&
      matchesAvailability &&
      matchesCapacity
    );
  });

  const trackedDriverPosition =
    selectedLoad?.driver_id && driverProfiles[selectedLoad.driver_id]
      ? ([
          driverProfiles[selectedLoad.driver_id].current_lat,
          driverProfiles[selectedLoad.driver_id].current_lng,
        ] as [number | undefined, number | undefined])
      : null;

  const normalizedTrackedDriverPosition =
    trackedDriverPosition &&
    trackedDriverPosition[0] != null &&
    trackedDriverPosition[1] != null
      ? ([trackedDriverPosition[0], trackedDriverPosition[1]] as [
          number,
          number,
        ])
      : null;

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

    const { error } = await supabase.rpc("submit_own_load_rating", {
      p_load_id: load.id,
      p_rating: score,
      p_comment: comment.trim() || null,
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
            {tab === "post" && t("postNewLoad")}
            {tab === "active" && t("activeLoads")}
            {tab === "notifications" && t("notifications")}
            {tab === "recruit" && "Recruit Drivers"}
            {tab === "track" && t("trackLoad")}
            {tab === "history" && t("deliveryHistory")}
            {tab === "profile" && t("yourProfile")}
          </h1>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-sm text-[rgb(var(--muted))]">
              {t("nActiveLoads", { count: activeLoads.length })}
            </div>
            <NotificationBell
              notifications={notifications}
              onMarkAllRead={() =>
                setNotifications((items) =>
                  items.map((item) => ({ ...item, unread: false })),
                )
              }
              onOpenPage={() => setTab("notifications")}
            />
          </div>
        </header>

        <section className="px-6 py-3 border-b border-zinc-100 dark:border-zinc-800 bg-[rgb(var(--surface))]/60 backdrop-blur-xl">
          <div className="rounded-2xl border border-white/20 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/70 px-4 py-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <p className="text-sm font-semibold inline-flex items-center gap-2">
                  <Languages className="w-4 h-4" /> Voice Assistant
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
                  <Mic className="w-4 h-4" /> Start Listening
                </button>
                <button
                  type="button"
                  className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-2"
                  onClick={() => SpeechRecognition.stopListening()}
                >
                  <MicOff className="w-4 h-4" /> Stop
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
                  className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 ${debugVoice ? "bg-amber-500 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}
                  onClick={() => setDebugVoice((value) => !value)}
                >
                  <Bug className="w-4 h-4" /> Debug {debugVoice ? "On" : "Off"}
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
          </div>
        </section>

        <div className="flex-1 overflow-hidden flex">
          {tab === "notifications" && (
            <div className="flex-1 p-6 overflow-y-auto">
              <div className="max-w-4xl mx-auto">
                <NotificationsPagePanel
                  title="Shipper Notifications"
                  notifications={notifications}
                  onMarkAllRead={() =>
                    setNotifications((items) =>
                      items.map((item) => ({ ...item, unread: false })),
                    )
                  }
                />
              </div>
            </div>
          )}

          {/* Post Load */}
          {tab === "post" && (
            <>
              <div
                className="flex-1 p-4 min-h-0 relative"
                style={{ minHeight: 0 }}
              >
                {mapClickMode && (
                  <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-brand-500 text-white px-6 py-3 rounded-2xl shadow-lg text-sm font-semibold animate-pulse-slow">
                    {t("clickMapToSet", { mode: mapClickMode })}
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
                  <h3 className="font-display font-bold">{t("loadDetails")}</h3>

                  {/* City search with suggestions */}
                  <div className="relative">
                    <label className="block text-sm font-medium mb-2">
                      {t("pickupLocation")}
                    </label>
                    <input
                      className="input-field"
                      placeholder={t("searchCityOrMap")}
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
                      {t("dropLocation")}
                    </label>
                    <input
                      className="input-field"
                      placeholder={t("searchCityOrMap")}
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
                      📤 {t("setPickupLabel")}
                    </button>
                    <button
                      type="button"
                      className={`flex-1 py-2 text-sm rounded-xl border-2 transition-all font-medium ${mapClickMode === "drop" ? "border-brand-500 bg-brand-50 dark:bg-brand-900/20 text-brand-700" : "border-zinc-200 dark:border-zinc-700"}`}
                      onClick={() =>
                        setMapClickMode(mapClickMode === "drop" ? null : "drop")
                      }
                    >
                      📥 {t("setDropLabel")}
                    </button>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Cargo weight (tons)
                    </label>
                    <input
                      className="input-field"
                      type="number"
                      min="0.1"
                      step="0.1"
                      required
                      placeholder="Enter load weight"
                      value={cargoWeight}
                      onChange={(e) => setCargoWeight(e.target.value)}
                    />
                  </div>

                  <div className="rounded-xl bg-brand-50 dark:bg-brand-900/20 px-4 py-3 text-sm">
                    <p className="font-semibold">Rate: ₹{LOAD_RATE_PER_KM}/km</p>
                    <p className="text-xs text-[rgb(var(--muted))] mt-1">
                      {pickupPoint && dropPoint
                        ? `Estimated load price: ₹${Math.round(haversineDistance(pickupPoint, dropPoint) * LOAD_RATE_PER_KM).toLocaleString("en-IN")}`
                        : "Select pickup and drop points to calculate price."}
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="btn-primary w-full flex items-center justify-center gap-2"
                    disabled={posting || !pickupPoint || !dropPoint}
                  >
                    {posting ? <Spinner size="sm" /> : null}
                    {posting ? t("posting") : t("postLoadBtn")}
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
                  <p>{t("noActiveLoadsCTA")}</p>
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
                            {t("pickup")}
                          </p>
                          <p className="text-sm font-medium">
                            {load.pickup_city ||
                              `${load.pickup_lat.toFixed(4)}, ${load.pickup_lng.toFixed(4)}`}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-1">
                            {t("drop")}
                          </p>
                          <p className="text-sm font-medium">
                            {load.drop_city ||
                              `${load.drop_lat.toFixed(4)}, ${load.drop_lng.toFixed(4)}`}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 mb-4">
                        <div className="p-3 rounded-xl bg-brand-50 dark:bg-brand-900/20">
                          <p className="text-xs text-[rgb(var(--muted))] mb-1">
                            Cargo weight
                          </p>
                          <p className="text-sm font-semibold">
                            {load.cargo_weight || "N/A"} tons
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20">
                          <p className="text-xs text-[rgb(var(--muted))] mb-1">
                            Load price
                          </p>
                          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            ₹{Math.round(Number(load.price || 0)).toLocaleString("en-IN")}
                          </p>
                        </div>
                      </div>

                      {/* driver info */}
                      {load.driver_id && driverProfiles[load.driver_id] && (
                        <div className="mb-4 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-1">
                            {t("driverLabel")}
                          </p>
                          <p className="text-sm font-medium">
                            {driverProfiles[load.driver_id].full_name}
                          </p>
                          <p className="text-xs">
                            {t("phoneLabel")}:{" "}
                            {driverProfiles[load.driver_id].phone}
                          </p>
                          {driverProfiles[load.driver_id].truck_type && (
                            <p className="text-xs">
                              Truck Type:{" "}
                              {driverProfiles[load.driver_id].truck_type}
                            </p>
                          )}
                          <p className="text-xs">
                            Rating:{" "}
                            {(driverRatingsById[load.driver_id] || 0).toFixed(
                              1,
                            )}
                            /5
                          </p>
                          {driverProfiles[load.driver_id].truck_number && (
                            <p className="text-xs">
                              {t("truckLabel")}:{" "}
                              {driverProfiles[load.driver_id].truck_number}
                            </p>
                          )}
                        </div>
                      )}

                      {/* actions */}
                      <div className="flex gap-2">
                        {load.status === "available" && !load.driver_id && (
                          <button
                            onClick={() => cancelLoad(load)}
                            className="btn-secondary flex-1 text-sm py-2"
                          >
                            {t("cancel")}
                          </button>
                        )}
                        {load.status === "in_transit" && (
                          <button
                            onClick={() => markDelivered(load)}
                            className="btn-primary flex-1 text-sm py-2"
                          >
                            {t("markAsDelivered")}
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
                    driverPosition={normalizedTrackedDriverPosition}
                  />
                </div>
              </div>
              <aside className="w-72 border-l border-zinc-100 dark:border-zinc-800 p-4 overflow-y-auto">
                <p className="text-sm font-medium text-[rgb(var(--muted))] mb-3">
                  {t("assignedLoads")}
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
                        <div className="text-xs mt-1 space-y-1">
                          <p>
                            {t("driverLabel")}:{" "}
                            {driverProfiles[load.driver_id].full_name}
                          </p>
                          <p>
                            {t("phoneLabel")}:{" "}
                            {driverProfiles[load.driver_id].phone}
                          </p>
                          <p>
                            Truck Type:{" "}
                            {driverProfiles[load.driver_id].truck_type || "N/A"}
                          </p>
                          <p>
                            Rating:{" "}
                            {(driverRatingsById[load.driver_id] || 0).toFixed(
                              1,
                            )}
                            /5
                          </p>
                        </div>
                      )}
                      <div className="mt-2 flex gap-2">
                        {load.status === "available" && !load.driver_id && (
                          <button
                            onClick={() => cancelLoad(load)}
                            className="btn-secondary text-xs py-1 px-2"
                          >
                            {t("cancel")}
                          </button>
                        )}
                        {load.status === "in_transit" && (
                          <button
                            onClick={() => markDelivered(load)}
                            className="btn-primary text-xs py-1 px-2"
                          >
                            {t("delivered")}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                {activeLoads.filter((l) => l.driver_id).length === 0 && (
                  <div className="text-center py-12 text-[rgb(var(--muted))] text-sm">
                    {t("noAssignedLoads")}
                  </div>
                )}
              </aside>
            </div>
          )}

          {tab === "recruit" && (
            <div className="flex-1 p-6 overflow-y-auto">
              <div className="max-w-5xl mx-auto space-y-4">
                <div className="glass-card">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-8 gap-3">
                    <div className="lg:col-span-2">
                      <label className="block text-sm font-medium mb-1">
                        Load for recruitment
                      </label>
                      <select
                        className="input-field"
                        value={selectedRecruitLoadId}
                        onChange={(e) =>
                          setSelectedRecruitLoadId(e.target.value)
                        }
                      >
                        <option value="">Select load</option>
                        {recruitableLoads.map((load) => (
                          <option key={load.id} value={load.id}>
                            #{load.id.slice(0, 8)} •{" "}
                            {load.pickup_city || "Pickup"} →{" "}
                            {load.drop_city || "Drop"}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-sm font-medium mb-1">
                        Search drivers
                      </label>
                      <input
                        className="input-field"
                        placeholder="Search by name, location, or truck type"
                        value={driverSearch}
                        onChange={(e) => setDriverSearch(e.target.value)}
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-sm font-medium mb-1">
                        Location
                      </label>
                      <input
                        className="input-field"
                        placeholder="Filter by city/route"
                        value={driverLocationFilter}
                        onChange={(e) =>
                          setDriverLocationFilter(e.target.value)
                        }
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Truck type
                      </label>
                      <select
                        className="input-field"
                        value={driverTruckType}
                        onChange={(e) => setDriverTruckType(e.target.value)}
                      >
                        <option value="">All</option>
                        <option value="mini">Mini</option>
                        <option value="medium">Medium</option>
                        <option value="heavy">Heavy</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Min rating
                      </label>
                      <select
                        className="input-field"
                        value={driverMinRating}
                        onChange={(e) =>
                          setDriverMinRating(Number(e.target.value))
                        }
                      >
                        <option value={0}>Any</option>
                        <option value={3}>3+</option>
                        <option value={4}>4+</option>
                        <option value={4.5}>4.5+</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Availability
                      </label>
                      <select
                        className="input-field"
                        value={driverAvailability}
                        onChange={(e) => setDriverAvailability(e.target.value)}
                      >
                        <option value="">All</option>
                        <option value="online">Online</option>
                        <option value="offline">Offline</option>
                      </select>
                    </div>
                  </div>
                </div>

                {loadingDrivers ? (
                  <div className="h-40 flex items-center justify-center">
                    <Spinner size="lg" />
                  </div>
                ) : filteredRecruitDrivers.length === 0 ? (
                  <div className="glass-card text-center py-12 text-[rgb(var(--muted))]">
                    No matching drivers found.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {filteredRecruitDrivers.map((driver) => (
                      <DriverRecruitmentCard
                        key={driver.id}
                        driver={driver}
                        disabled={recruitingDriverId === driver.id}
                        onRecruit={openAssignModal}
                      />
                    ))}
                  </div>
                )}
              </div>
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
                        {t("totalShipped")}
                      </p>
                      <p className="font-display text-3xl font-bold">
                        {t("nLoads", { count: historyLoads.length })}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[rgb(var(--muted))]">
                        {t("totalSpend")}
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
                            {load.driver_id && driverProfiles[load.driver_id]
                              ? driverProfiles[load.driver_id].full_name
                              : t("driverLabel")}
                          </p>
                          <p className="text-xs text-[rgb(var(--muted))]">
                            {new Date(load.created_at).toLocaleDateString(
                              "en-IN",
                            )}
                          </p>
                        </div>
                        <span className="text-xs bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-full">
                          {t("delivered")}
                        </span>
                      </div>

                      {/* Pickup and Drop locations */}
                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-0.5">
                            {t("pickup")}
                          </p>
                          <p className="text-xs font-medium">
                            {load.pickup_city ||
                              `${load.pickup_lat.toFixed(3)}, ${load.pickup_lng.toFixed(3)}`}
                          </p>
                        </div>
                        <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800">
                          <p className="text-xs text-[rgb(var(--muted))] mb-0.5">
                            {t("drop")}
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
                            {t("driverLabel")}
                          </p>
                          <p className="text-xs font-medium">
                            {driverProfiles[load.driver_id].full_name}
                          </p>
                          <p className="text-xs">
                            {driverProfiles[load.driver_id].phone}
                          </p>
                          {driverProfiles[load.driver_id].truck_number && (
                            <p className="text-xs">
                              {t("truckLabel")}:{" "}
                              {driverProfiles[load.driver_id].truck_number}
                            </p>
                          )}

                          {/* Rating */}
                          <div className="mt-3 border-t border-zinc-200 dark:border-zinc-700 pt-3">
                            <p className="text-xs text-[rgb(var(--muted))] mb-1">
                              {t("yourRating")}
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
                                    {t("rateDriver")}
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
                                      placeholder={t("leaveComment")}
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
                                          ? t("submitting")
                                          : t("submitRating")}
                                      </button>
                                      <button
                                        onClick={() =>
                                          toggleRatingForm(load.id)
                                        }
                                        className="btn-secondary text-sm"
                                      >
                                        {t("cancel")}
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
                      <p>{t("noCompletedDeliveriesYet")}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {assignModalDriver ? (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-[1.5rem] bg-[rgb(var(--surface))] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-xl font-bold">Assign Load</h2>
                <p className="text-sm text-[rgb(var(--muted))] mt-1">
                  Assign a load to {assignModalDriver.full_name}.
                </p>
              </div>
              <button
                type="button"
                className="text-sm font-semibold text-[rgb(var(--muted))]"
                onClick={closeAssignModal}
              >
                Close
              </button>
            </div>

            <label className="block text-sm font-medium mb-2">
              Select load
            </label>
            <select
              className="input-field"
              value={assignModalLoadId}
              onChange={(e) => setAssignModalLoadId(e.target.value)}
            >
              <option value="">Select load</option>
              {recruitableLoads.map((load) => (
                <option key={load.id} value={load.id}>
                  {formatRecruitLoadOption(load)}
                </option>
              ))}
            </select>

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={closeAssignModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!assignModalLoadId || recruitingDriverId !== null}
                onClick={() =>
                  assignLoad(assignModalDriver.id, assignModalLoadId)
                }
              >
                Assign Load
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ToastContainer toasts={toasts} remove={removeToast} />
    </div>
  );
}
