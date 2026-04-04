import React, { useMemo, useRef, useState } from "react";
import { MapPin, Menu, Mic, Radar, Wifi, WifiOff } from "lucide-react";
import { NotificationBell, NotificationItem } from "./NotificationBell";
import { useTranslation } from "react-i18next";

interface SpeechRecognitionResultLike {
  [index: number]: { transcript: string };
  isFinal: boolean;
  length: number;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: SpeechRecognitionResultLike;
    length: number;
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous?: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onstart?: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface Props {
  title: string;
  subtitle: string;
  locationLabel?: string;
  onMenuToggle: () => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onNotificationsOpen?: () => void;
  onVoiceCommand: (command: string) => void;
  onVoiceUnavailable?: () => void;
  trackingActive: boolean;
  themeToggle?: React.ReactNode;
}

export function Navbar({
  title,
  subtitle,
  locationLabel,
  onMenuToggle,
  notifications,
  onMarkAllRead,
  onNotificationsOpen,
  onVoiceCommand,
  onVoiceUnavailable,
  trackingActive,
  themeToggle,
}: Props) {
  const { t, i18n } = useTranslation();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const recognitionCtor = useMemo(() => {
    const scopedWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    return (
      scopedWindow.SpeechRecognition ||
      scopedWindow.webkitSpeechRecognition ||
      null
    );
  }, []);

  function handleVoiceToggle() {
    if (!recognitionCtor) {
      onVoiceUnavailable?.();
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const recognition = new recognitionCtor();
    const preferredLanguage = i18n.resolvedLanguage || i18n.language || "en";
    if (preferredLanguage.startsWith("te")) {
      recognition.lang = "te-IN";
    } else if (preferredLanguage.startsWith("hi")) {
      recognition.lang = "hi-IN";
    } else {
      recognition.lang = "en-IN";
    }
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      setListening(true);
    };
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) {
        onVoiceCommand(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      onVoiceUnavailable?.();
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognitionRef.current = recognition;
    recognition.start();
  }

  return (
    <header className="sticky top-0 z-20 border-b border-white/20 dark:border-zinc-800 bg-[rgb(var(--bg))]/70 backdrop-blur-2xl px-4 md:px-6 py-4">
      <div className="rounded-[1.75rem] overflow-hidden bg-gradient-to-r from-slate-950 via-brand-900 to-cyan-800 text-white shadow-2xl shadow-black/15">
        <div className="px-5 md:px-6 py-5 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <button
                type="button"
                onClick={onMenuToggle}
                className="md:hidden mt-0.5 w-10 h-10 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center"
                aria-label={t("openSidebar")}
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.32em] text-cyan-100/80">
                  {t("driverControl")}
                </p>
                <h1 className="font-display text-2xl md:text-3xl font-bold truncate mt-1">
                  {title}
                </h1>
                <p className="text-sm text-slate-200/80 mt-1 max-w-2xl">
                  {subtitle}
                </p>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-3">
              {themeToggle}
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center transition-colors ${
                  listening
                    ? "bg-rose-500 border-rose-300 text-white"
                    : "bg-white/10 border-white/15 text-white"
                }`}
                aria-label={t("voiceAssistant")}
              >
                <Mic className="w-5 h-5" />
              </button>
              <NotificationBell
                notifications={notifications}
                onMarkAllRead={onMarkAllRead}
                onOpenPage={onNotificationsOpen}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-100/85">
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/10 border border-white/10">
              <Radar className="w-4 h-4" />
              {t("aiActive")}
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/10 border border-white/10">
              {trackingActive ? (
                <Wifi className="w-4 h-4 text-emerald-300" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-300" />
              )}
              {trackingActive
                ? t("locationSyncEvery10Seconds")
                : t("liveLocationUnavailable")}
            </div>
            {locationLabel ? (
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/10 border border-white/10">
                <MapPin className="w-4 h-4" />
                {locationLabel}
              </div>
            ) : null}
          </div>

          <div className="flex md:hidden items-center gap-3">
            {themeToggle}
            <button
              type="button"
              onClick={handleVoiceToggle}
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center transition-colors ${
                listening
                  ? "bg-rose-500 border-rose-300 text-white"
                  : "bg-white/10 border-white/15 text-white"
              }`}
              aria-label={t("voiceAssistant")}
            >
              <Mic className="w-5 h-5" />
            </button>
            <NotificationBell
              notifications={notifications}
              onMarkAllRead={onMarkAllRead}
              onOpenPage={onNotificationsOpen}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
