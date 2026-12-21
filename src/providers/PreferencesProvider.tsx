import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PreferencesContext } from "@/context/preferences";
import { STORAGE_KEYS } from "@/constants/storage";
import { asset } from "@/utils/asset";
import { arabic, bengali, hinglish, hindi } from "@/i18n/strings";
import { setLiveLanguage, type LiveLanguage } from "@/i18n/live";

export type AppLanguage = "system" | "en" | "hinglish" | "hi" | "bn" | "ar";
export type MessageSound = "silent" | "note" | "ping" | "pop" | "soft";
export type Ringtone = "phone" | "classic" | "pulse" | "marimba";

export interface Preferences {
  language: AppLanguage;
  notifications: boolean;
  messageSound: MessageSound;
  ringtone: Ringtone;
  logo: string;
}

export interface PreferencesContextValue extends Preferences {
  setLanguage: (value: AppLanguage) => void;
  setNotifications: (value: boolean) => void;
  setMessageSound: (value: MessageSound) => void;
  setRingtone: (value: Ringtone) => void;
  setLogo: (value: string) => void;
  playMessageSound: (value?: MessageSound) => void;
  playRingtone: (value?: Ringtone) => void;
  t: (key: string) => string;
}

const STORAGE_KEY = STORAGE_KEYS.preferences;

const defaults: Preferences = {
  language: "system",
  notifications: true,
  messageSound: "note",
  ringtone: "phone",
  logo: "pink",
};

function readPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return {
      language: ["en", "hinglish", "hi", "bn", "ar"].includes(String(parsed.language)) ? (parsed.language as AppLanguage) : "system",
      notifications: parsed.notifications !== false,
      messageSound: ["silent", "note", "ping", "pop", "soft"].includes(String(parsed.messageSound)) ? parsed.messageSound as MessageSound : defaults.messageSound,
      ringtone: ["phone", "classic", "pulse", "marimba"].includes(String(parsed.ringtone)) ? parsed.ringtone as Ringtone : defaults.ringtone,
      logo: typeof parsed.logo === "string" && parsed.logo ? parsed.logo : defaults.logo,
    };
  } catch {
    return defaults;
  }
}

function resolvedLanguage(language: AppLanguage) {
  if (language !== "system") return language;
  const code = typeof navigator === "undefined" ? "en" : navigator.language.slice(0, 2).toLowerCase();
  return code === "hi" || code === "bn" || code === "ar" ? code : "en";
}

function tone(context: AudioContext, frequency: number, start: number, duration: number, volume = 0.05, type: OscillatorType = "sine") {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, context.currentTime + start);
  gain.gain.setValueAtTime(0.0001, context.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(context.currentTime + start);
  oscillator.stop(context.currentTime + start + duration + 0.02);
}

function playPattern(kind: MessageSound | Ringtone) {
  if (kind === "silent" || typeof window === "undefined") return;
  const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  void context.resume().catch(() => undefined);
  const start = 0;
  if (kind === "note") tone(context, 880, start, 0.22, 0.045);
  else if (kind === "ping") {
    tone(context, 1046.5, start, 0.14, 0.04);
    tone(context, 1318.5, start + 0.11, 0.2, 0.04);
  } else if (kind === "pop") {
    tone(context, 392, start, 0.07, 0.06, "triangle");
    tone(context, 523.25, start + 0.055, 0.09, 0.035, "triangle");
  } else if (kind === "soft") {
    tone(context, 523.25, start, 0.25, 0.03);
    tone(context, 659.25, start + 0.09, 0.28, 0.03);
  } else if (kind === "phone") {
    [0, 0.36].forEach((offset) => {
      tone(context, 440, start + offset, 0.22, 0.045, "square");
      tone(context, 480, start + offset, 0.22, 0.035, "square");
    });
  } else if (kind === "classic") {
    [660, 880, 660].forEach((frequency, index) => tone(context, frequency, start + index * 0.2, 0.2, 0.035, "triangle"));
  } else if (kind === "pulse") {
    [0, 0.22, 0.44].forEach((offset) => tone(context, 740, start + offset, 0.14, 0.035));
  } else if (kind === "marimba") {
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => tone(context, frequency, start + index * 0.13, 0.2, 0.035, "triangle"));
  }
  window.setTimeout(() => void context.close().catch(() => undefined), 1800);
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>(readPreferences);
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Storage is optional.
    }
    const language = resolvedLanguage(preferences.language);
    document.documentElement.lang = language === "hinglish" ? "hi-Latn" : language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) icon.href = asset(`/logos/${preferences.logo || "pink"}.webp`);
  }, [preferences]);

  const update = useCallback(<K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setPreferences((current) => ({ ...current, [key]: value }));
  }, []);

  const setLanguage = useCallback((value: AppLanguage) => update("language", value), [update]);
  const setNotifications = useCallback((value: boolean) => update("notifications", value), [update]);
  const setMessageSound = useCallback((value: MessageSound) => update("messageSound", value), [update]);
  const setRingtone = useCallback((value: Ringtone) => update("ringtone", value), [update]);
  const setLogo = useCallback((value: string) => update("logo", value), [update]);

  const playMessageSound = useCallback((value?: MessageSound) => playPattern(value ?? preferencesRef.current.messageSound), []);
  const playRingtone = useCallback((value?: Ringtone) => playPattern(value ?? preferencesRef.current.ringtone), []);

  const t = useCallback((key: string) => {
    const language = resolvedLanguage(preferencesRef.current.language);
    if (language === "hinglish") return hinglish[key] ?? key;
    if (language === "hi") return hindi[key] ?? key;
    if (language === "bn") return bengali[key] ?? key;
    if (language === "ar") return arabic[key] ?? key;
    return key;
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      ...preferences,
      setLanguage,
      setNotifications,
      setMessageSound,
      setRingtone,
      setLogo,
      playMessageSound,
      playRingtone,
      t,
    }),
    [preferences, setLanguage, setNotifications, setMessageSound, setRingtone, setLogo, playMessageSound, playRingtone, t],
  );

  setLiveLanguage(resolvedLanguage(preferences.language) as LiveLanguage);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

