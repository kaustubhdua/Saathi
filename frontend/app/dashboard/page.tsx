"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { answerQuestion } from "../../lib/engine/ask.mjs";
import { reconstruct } from "../../lib/engine/intent.mjs";
import { detectLanguage } from "../../lib/engine/text.mjs";
import LocalDocumentOCR from "../../components/LocalDocumentOCR";

import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Circle, CloudRain, FileQuestion, Mic2,
  ShieldCheck, Square, UserRound, Volume2, Wheat,
} from "lucide-react";


type Source = { name: string; url?: string | null; retrieved_at?: string | null; freshness_note?: string | null; freshness_status?: string | null };
type Evidence = { name: string; url?: string | null; retrieved_at?: string | null; freshness_note?: string | null; freshness_status?: string | null };
type ReadyCapabilities = { core_agent?: boolean; telephony?: boolean; telephony_realtime?: boolean; reasoning?: boolean; mandi?: boolean; speech?: boolean; weather?: boolean; documents?: boolean; local_ocr?: boolean; reminders_configured?: boolean };
type ConsentSnapshot = { memory: { granted: boolean; recorded_at: string | null }; outbound_calls: { granted: boolean; recorded_at: string | null } };
type HouseholdTask = { task_id: string; title: string; status: "pending" | "completed" | "cancelled" | "escalated"; missing_items: string[]; scheduled_callback: string | null; timezone_name?: string };
type HouseholdNotification = { notification_id: string; task_id: string; title: string; body: string; created_at: string; read_at: string | null };
type HouseholdMemory = { memory_id: string; memory_type: string; key_name: string; value_text: string; source: "user_confirmed" | string; updated_at: string | null; expires_at: string | null };

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

type BrowserSpeechWindow = Window & {
  SpeechRecognition?: BrowserSpeechRecognitionConstructor;
  webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
};

type Claim = { text: string; url: string; source: string; checkedOn: string; stale: boolean };
type Result = {
  offerWork?: "fact" | "stuck";
  reply: string;
  intent: string;
  demo: boolean;
  correlation_id?: string;
  source?: Source;
  sources?: Evidence[];
  escalated?: boolean;
  escalation_reason?: string | null;
  confidence?: number | null;
  tool_name?: string | null;
  latency_ms?: number | null;
};

function toLocalDateTimeInput(date: Date) { const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000); return local.toISOString().slice(0, 16); }

const scenarios = [
  { id: "work", label: "Government work", text: "फैमिली आईडी ठीक करवाने की फीस लगती है क्या?", icon: FileQuestion },
  { id: "mandi", label: "Mandi price", text: "सोनीपत मंडी में गेहूं का आज क्या भाव है?", icon: Wheat },
  { id: "weather", label: "Weather", text: "कल सोनीपत में बारिश होगी क्या?", icon: CloudRain },
  { id: "scheme", label: "Farm schemes", text: "मेरे लिए किसान की सरकारी योजना बताओ", icon: ShieldCheck },
  { id: "human", label: "Talk to a person", text: "मुझे किसी इंसान से बात करनी है", icon: UserRound },
] as const;

const say = (reply: string, english: boolean, done: () => void) => {
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(reply);
  utterance.lang = english ? "en-IN" : "hi-IN";
  utterance.onend = done;
  window.speechSynthesis.speak(utterance);
};

/** Government-work questions are answered here from checked facts; nothing is sent. Null means the server should try. */
function fromCheckedFacts(text: string): Result | null {
  const english = detectLanguage(text) === "en";
  const known = answerQuestion(text, null, english ? "en" : "hi") as { claims: Claim[]; fallback: Claim | null; conflict: string | null } | null;
  const base = { intent: english ? "government work" : "सरकारी काम", demo: false, escalated: false } as Partial<Result>;
  if (known) {
    const claims = known.claims.length ? known.claims : known.fallback ? [known.fallback] : [];
    const none = english ? "Saathi has no checked official answer to this, so it will not guess." : "इसका कोई जाँचा हुआ सरकारी जवाब साथी के पास नहीं है, इसलिए वह अंदाज़ा नहीं लगाएगा।";
    const pages = [...new Map(claims.map((c) => [c.url, c])).values()];
    return { ...base, tool_name: "checked facts on this device", offerWork: "fact", reply: [...(known.claims.length ? [] : [none]), ...claims.map((c) => c.text), ...(known.conflict ? [known.conflict] : [])].join(" "),
      sources: pages.map((c) => ({ name: c.source, url: c.url, freshness_note: `Official page, read on ${c.checkedOn.split("-").reverse().join("/")}. Check it before you act.`, freshness_status: c.stale ? "stale" : "checked" })) } as Result;
  }
  const { goal, symptom } = reconstruct(text);
  if (goal === "unknown" || !symptom) return null;
  return { ...base, offerWork: "stuck", sources: [], reply: english ? "This sounds like work that is stuck with an office. Saathi can find what is holding it up." : "यह किसी दफ़्तर में अटका काम लगता है। साथी पता कर सकता है कि रुका कहाँ है।" } as Result;
}

const plain = (name: string) => name.replace(/[_.]/g, " ");

export default function Dashboard() {
  const router = useRouter();
  const [message, setMessage] = useState<string>(scenarios[0].text);
  const [scenario, setScenario] = useState("work");
  const [result, setResult] = useState<Result | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [voiceState, setVoiceState] = useState<"idle" | "listening" | "thinking" | "speaking">("idle");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [apiOnline, setApiOnline] = useState(false);
  const [apiReady, setApiReady] = useState(false);
  const [capabilities, setCapabilities] = useState<ReadyCapabilities>({});
  const [demoMode, setDemoMode] = useState(true);
  const [authStatus, setAuthStatus] = useState<{ loading: boolean; configured: boolean; phoneSuffix: string | null; householdReady: boolean }>({ loading: true, configured: false, phoneSuffix: null, householdReady: false });
  const [consentStatus, setConsentStatus] = useState<ConsentSnapshot | null>(null);
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentMessage, setConsentMessage] = useState<string | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [householdMemories, setHouseholdMemories] = useState<HouseholdMemory[] | null>(null);
  const [memoryType, setMemoryType] = useState("preference");
  const [memoryKey, setMemoryKey] = useState("");
  const [memoryValue, setMemoryValue] = useState("");
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const [memoryMessage, setMemoryMessage] = useState<string | null>(null);
  const [householdTasks, setHouseholdTasks] = useState<HouseholdTask[] | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskReminderAt, setTaskReminderAt] = useState("");
  const [taskReminderMin, setTaskReminderMin] = useState("");
  const [householdNotifications, setHouseholdNotifications] = useState<HouseholdNotification[] | null>(null);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskMessage, setTaskMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/backend/health/ready", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("health check failed");
        const body = await response.json();
        setApiOnline(true);
        setApiReady(body.status === "ready");
        setCapabilities(body.provider_contracts || {});
        setDemoMode(body.demo_mode !== false);
      })
      .catch(() => {
        setApiOnline(false);
        setApiReady(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/session", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        setAuthStatus({ loading: false, configured: body.authConfigured === true, phoneSuffix: body.phoneVerified === true ? body.phoneSuffix : null, householdReady: body.householdContextVerified === true });
      })
      .catch(() => setAuthStatus({ loading: false, configured: false, phoneSuffix: null, householdReady: false }));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!authStatus.householdReady) return;
    const controller = new AbortController();
    fetch("/backend/api/v1/household/consent", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.detail || "Consent status is unavailable.");
        setConsentStatus(body);
        if (body.memory?.granted !== true) setHouseholdMemories(null);
        setConsentError(null);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setConsentError(cause instanceof Error ? cause.message : "Consent status is unavailable.");
      });
    return () => controller.abort();
  }, [authStatus.householdReady]);

  useEffect(() => {
    if (!authStatus.householdReady || consentStatus?.memory.granted !== true) return;
    const controller = new AbortController();
    fetch("/backend/api/v1/household/memories", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.memories)) throw new Error(body.detail || "Saved memories are unavailable.");
        setHouseholdMemories(body.memories);
        setMemoryError(null);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setMemoryError(cause instanceof Error ? cause.message : "Saved memories are unavailable.");
      });
    return () => controller.abort();
  }, [authStatus.householdReady, consentStatus?.memory.granted]);

  useEffect(() => {
    if (!authStatus.householdReady) return;
    const controller = new AbortController();
    fetch("/backend/api/v1/household/tasks", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.tasks)) throw new Error(body.detail || "Saved tasks are unavailable.");
        setHouseholdTasks(body.tasks);
        setTaskError(null);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setTaskError(cause instanceof Error ? cause.message : "Saved tasks are unavailable.");
      });
    return () => controller.abort();
  }, [authStatus.householdReady]);

  useEffect(() => {
    const updateMinimum = () => setTaskReminderMin(toLocalDateTimeInput(new Date(Date.now() + 60_000)));
    updateMinimum();
    const clock = window.setInterval(updateMinimum, 30_000);
    return () => window.clearInterval(clock);
  }, []);

  useEffect(() => {
    if (!authStatus.householdReady || capabilities.reminders_configured !== true) return;
    const controller = new AbortController();
    const loadNotifications = async () => {
      try {
        const response = await fetch("/backend/api/v1/household/notifications", { signal: controller.signal, cache: "no-store" });
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.notifications)) throw new Error(body.detail || "In-app reminders are unavailable.");
        setHouseholdNotifications(body.notifications);
        setNotificationError(null);
      } catch (cause) {
        if (!controller.signal.aborted) setNotificationError(cause instanceof Error ? cause.message : "In-app reminders are unavailable.");
      }
    };
    void loadNotifications();
    const interval = window.setInterval(() => void loadNotifications(), 30_000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [authStatus.householdReady, capabilities.reminders_configured]);

  const updateConsent = async (purpose: "memory" | "outbound_calls", granted: boolean) => {
    setConsentBusy(true);
    setConsentError(null);
    setConsentMessage(null);
    try {
      const response = await fetch("/backend/api/v1/household/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose, granted }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Consent could not be updated.");
      const statusResponse = await fetch("/backend/api/v1/household/consent", { cache: "no-store" });
      const statusBody = await statusResponse.json();
      if (!statusResponse.ok) throw new Error(statusBody.detail || "Consent status could not be refreshed.");
      setConsentStatus(statusBody);
      if (purpose === "memory" && !granted) setHouseholdMemories(null);
      setConsentMessage(purpose === "memory"
        ? (granted ? "Household memory consent saved." : "Household memory consent revoked; stored memory is purged by the database guard.")
        : (granted ? "Outbound-call consent saved. This does not place a call." : "Outbound-call consent revoked."));
    } catch (cause) {
      setConsentError(cause instanceof Error ? cause.message : "Consent could not be updated.");
    } finally {
      setConsentBusy(false);
    }
  };

  const signOut = async () => {
    setConsentError(null);
    try {
      const response = await fetch("/api/auth/signout", { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Sign out failed.");
      setAuthStatus((current) => ({ ...current, loading: false, phoneSuffix: null, householdReady: false }));
      setConsentStatus(null);
      setConsentMessage(null);
      setHouseholdTasks(null);
      setTaskTitle("");
      setTaskMessage(null);
      setTaskError(null);
      setHouseholdMemories(null);
      setMemoryKey("");
      setMemoryValue("");
      setMemoryMessage(null);
      setMemoryError(null);
    } catch (cause) {
      setConsentError(cause instanceof Error ? cause.message : "Sign out could not be completed. Please retry.");
    }
  };

  const saveHouseholdMemory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authStatus.householdReady || consentStatus?.memory.granted !== true) return;
    setMemoryBusy(true);
    setMemoryError(null);
    setMemoryMessage(null);
    try {
      const response = await fetch("/backend/api/v1/household/memories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memory_type: memoryType.trim(), key_name: memoryKey.trim(), value_text: memoryValue.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Memory could not be saved.");
      setHouseholdMemories((current) => [body as HouseholdMemory, ...(current || []).filter((item) => !(item.memory_type === body.memory_type && item.key_name === body.key_name))]);
      setMemoryKey("");
      setMemoryValue("");
      setMemoryMessage("Saved only because you explicitly confirmed it.");
    } catch (cause) {
      setMemoryError(cause instanceof Error ? cause.message : "Memory could not be saved.");
    } finally {
      setMemoryBusy(false);
    }
  };

  const deleteHouseholdMemory = async (memoryId: string) => {
    setMemoryBusy(true);
    setMemoryError(null);
    setMemoryMessage(null);
    try {
      const response = await fetch("/backend/api/v1/household/memories/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memory_id: memoryId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Memory could not be deleted.");
      setHouseholdMemories((current) => (current || []).filter((item) => item.memory_id !== memoryId));
      setMemoryMessage("Saved memory deleted.");
    } catch (cause) {
      setMemoryError(cause instanceof Error ? cause.message : "Memory could not be deleted.");
    } finally {
      setMemoryBusy(false);
    }
  };

  const createHouseholdTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title || !authStatus.householdReady) return;
    setTaskBusy(true);
    setTaskError(null);
    setTaskMessage(null);
    try {
      const idempotencyKey = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : undefined;
      const scheduledDate = taskReminderAt ? new Date(taskReminderAt) : null;
      if (scheduledDate && (!Number.isFinite(scheduledDate.getTime()) || scheduledDate.getTime() < Date.now() + 60_000)) {
        throw new Error("Choose a reminder at least one minute in the future.");
      }
      const timezoneName = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const response = await fetch("/backend/api/v1/household/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
          ...(scheduledDate ? { scheduled_callback: scheduledDate.toISOString(), timezone_name: timezoneName } : {}),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Task could not be saved.");
      setHouseholdTasks((current) => [body as HouseholdTask, ...(current || []).filter((item) => item.task_id !== body.task_id)]);
      setTaskTitle("");
      setTaskReminderAt("");
      setTaskMessage(scheduledDate ? "Task saved. An in-app reminder is scheduled; Saathi will not place a phone call." : "Task saved. No reminder was scheduled.");
    } catch (cause) {
      setTaskError(cause instanceof Error ? cause.message : "Task could not be saved.");
    } finally {
      setTaskBusy(false);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    setNotificationBusy(true);
    setNotificationError(null);
    try {
      const response = await fetch("/backend/api/v1/household/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notification_id: notificationId }),
      });
      const body = await response.json();
      if (!response.ok || body.read !== true) throw new Error(body.detail || "Reminder could not be marked read.");
      setHouseholdNotifications((current) => (current || []).map((item) => item.notification_id === notificationId ? { ...item, read_at: new Date().toISOString() } : item));
    } catch (cause) {
      setNotificationError(cause instanceof Error ? cause.message : "Reminder could not be marked read.");
    } finally {
      setNotificationBusy(false);
    }
  };

  const updateHouseholdTaskStatus = async (taskId: string, status: "completed" | "cancelled") => {
    setTaskBusy(true);
    setTaskError(null);
    setTaskMessage(null);
    try {
      const response = await fetch("/backend/api/v1/household/tasks/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task_id: taskId, status }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Task status could not be updated.");
      setHouseholdTasks((current) => (current || []).filter((item) => item.task_id !== taskId));
      setTaskMessage(status === "completed" ? "Task marked complete." : "Task cancelled.");
    } catch (cause) {
      setTaskError(cause instanceof Error ? cause.message : "Task status could not be updated.");
    } finally {
      setTaskBusy(false);
    }
  };

  const trace = useMemo(() => {
    if (!result) return [];
    const count = result.sources?.length || (result.source ? 1 : 0);
    return [
      [`Understood as: ${plain(result.intent)}`, true],
      [result.tool_name ? `Looked it up with: ${plain(result.tool_name)}` : "No lookup was needed", true],
      [count ? `${count} source${count > 1 ? "s" : ""} attached` : "No source attached", count > 0],
      ...(result.escalated ? [["Marked for a person to help", true]] : []),
      ...(typeof result.latency_ms === "number" && result.latency_ms >= 100 ? [[`Took ${(result.latency_ms / 1000).toFixed(1)} seconds`, true]] : []),
    ] as [string, boolean][];
  }, [result]);

  const selectScenario = (id: string) => {
    window.speechSynthesis?.cancel();
    const item = scenarios.find((entry) => entry.id === id) ?? scenarios[0];
    setScenario(id);
    setMessage(item.text);
    setResult(null);
    setRequestError(null);
    setVoiceState("idle");
  };

  // The front page links straight to a kind of question.
  useEffect(() => {
    const asked = scenarios.find((entry) => entry.id === new URLSearchParams(window.location.search).get("ask"));
    if (asked) queueMicrotask(() => { setScenario(asked.id); setMessage(asked.text); });
  }, []);

  const toggleVoice = async () => {
    setVoiceError(null);

    // Demo-mode fallback: use the browser's native speech stack when Sarvam
    // is not configured. This is explicitly local/browser voice, not provider STT/TTS.
    if (!capabilities.speech) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        return;
      }
      const SpeechRecognition = (window as BrowserSpeechWindow).SpeechRecognition || (window as BrowserSpeechWindow).webkitSpeechRecognition;
      if (!SpeechRecognition) {
        setVoiceError("This browser cannot turn speech into text. Type your question instead.");
        return;
      }
      const recognition = new SpeechRecognition();
      recognition.lang = "hi-IN";
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setMessage(transcript);
          void runAgent(transcript);
        }
      };
      recognition.onerror = (event) => {
        recognitionRef.current = null;
        setVoiceState("idle");
        setVoiceError(event.error ? `Browser speech error: ${event.error}` : "Browser speech recognition failed.");
      };
      recognition.onend = () => {
        recognitionRef.current = null;
        setVoiceState("idle");
      };
      recognitionRef.current = recognition;
      setVoiceState("listening");
      recognition.start();
      return;
    }

    if (recorderRef.current) {
      recorderRef.current.stop();
      setVoiceState("thinking");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceError("Browser microphone recording is not available here.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        recorderRef.current = null;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) {
          setVoiceState("idle");
          setVoiceError("No voice was captured.");
          return;
        }

        setLoading(true);
        setVoiceState("thinking");
        try {
          const form = new FormData();
          form.append("audio", blob, "caller.webm");
          form.append("language", "hi");
          const response = await fetch("/backend/api/v1/voice/turn", { method: "POST", body: form });
          const body = await response.json();
          if (!response.ok) throw new Error(body.detail || `Voice request failed: ${response.status}`);
          setMessage(body.transcript || message);
          setResult(body);
          setVoiceState(body.audio_base64 ? "speaking" : "idle");

          if (body.audio_base64) {
            const bytes = Uint8Array.from(atob(body.audio_base64), (char) => char.charCodeAt(0));
            const audio = new Audio(URL.createObjectURL(new Blob([bytes], { type: body.audio_mime_type || "audio/wav" })));
            audio.onended = () => { URL.revokeObjectURL(audio.src); setVoiceState("idle"); };
            await audio.play();
          }
        } catch (error) {
          setVoiceState("idle");
          setVoiceError(error instanceof Error ? error.message : "Voice provider is not configured.");
        } finally {
          setLoading(false);
        }
      };
      recorder.start();
      setVoiceState("listening");
    } catch {
      setVoiceError("Microphone permission was denied or unavailable.");
      setVoiceState("idle");
    }
  };

  const runAgent = async (requestMessage = message) => {
    const local = fromCheckedFacts(requestMessage);
    if (local) {
      setRequestError(null);
      setResult(local);
      if ("speechSynthesis" in window) { setVoiceState("speaking"); say(local.reply, detectLanguage(requestMessage) === "en", () => setVoiceState("idle")); }
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20_000);
    setLoading(true);
    setRequestError(null);
    setResult(null);
    setVoiceState("thinking");
    try {
      const response = await fetch("/backend/api/v1/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: requestMessage, language: "hi" }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`Agent request failed: ${response.status}`);
      const body: unknown = await response.json();
      if (!body || typeof body !== "object" || !("reply" in body) || typeof body.reply !== "string" || !body.reply.trim() || !("intent" in body) || typeof body.intent !== "string") {
        throw new Error("Saathi returned an invalid response. Please retry.");
      }
      const resultBody = body as Result;
      setResult(resultBody);
      if (!capabilities.speech && typeof window !== "undefined" && "speechSynthesis" in window && resultBody.reply) {
        setVoiceState("speaking");
        say(resultBody.reply, !/[\u0900-\u097F]/.test(resultBody.reply), () => setVoiceState("idle"));
      } else {
        setVoiceState("idle");
      }
    } catch (error) {
      setVoiceState("idle");
      setRequestError(error instanceof DOMException && error.name === "AbortError"
        ? "Saathi request timed out after 20 seconds. Check your connection and retry."
        : error instanceof Error
          ? error.message
          : "Saathi could not complete this request. Check your connection and retry.");
    } finally {
      window.clearTimeout(timeout);
      setLoading(false);
    }
  };

  const run = () => runAgent();
  const startWork = () => {
    window.speechSynthesis?.cancel();
    try { sessionStorage.setItem("saathi-start", JSON.stringify({ words: message, lang: detectLanguage(message) === "en" ? "en" : "hi" })); } catch { /* the next page starts empty */ }
    router.push("/journey");
  };

  const sources = result ? (result.sources?.length ? result.sources : result.source ? [result.source] : []) : [];
  const listening = voiceState === "listening";

  return (
    <main className="wrap page">
      <header className="page-head">
        <h1>Ask a question</h1>
        <p>Pensions, Family ID, certificates, mandi prices and weather, in Hindi, Haryanvi or English. Every checked answer shows where it came from.</p>
        <p className="muted" role="status" aria-live="polite">{!apiOnline ? "Saathi's server is not connected, so questions cannot be answered right now." : demoMode ? "Practice mode: prices and weather here are examples, not today's figures." : apiReady ? "Connected to live sources." : "Connected. Some sources are not ready."}</p>
      </header>

      <div className="ask-grid">
        <section className="card" aria-labelledby="ask-title">
          <h2 id="ask-title">What would you like to know?</h2>
          <div className="choices" role="tablist" aria-label="Question types">
              {scenarios.map(({ id, label, icon: Icon }) => (
                <button
                  type="button"
                  key={id}
                  role="tab"
                  data-scenario-tab={id}
                  tabIndex={scenario === id ? 0 : -1}
                  aria-selected={scenario === id}
                  onClick={() => selectScenario(id)}
                  onKeyDown={(event) => {
                    const current = scenarios.findIndex((item) => item.id === id);
                    let next = current;
                    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (current + 1) % scenarios.length;
                    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (current - 1 + scenarios.length) % scenarios.length;
                    else if (event.key === "Home") next = 0;
                    else if (event.key === "End") next = scenarios.length - 1;
                    else return;
                    event.preventDefault();
                    const nextId = scenarios[next].id;
                    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                    selectScenario(nextId);
                  }}
                >
                  <Icon size={18} aria-hidden="true" />{label}
                </button>
              ))}
            </div>
          <label className="field"><span className="sr">Your question</span><textarea rows={3} lang="hi" value={message} onChange={(event) => setMessage(event.target.value)} /></label>
          <div className="ask-actions">
            <button type="button" className={`btn is-quiet ${listening ? "voice-on" : ""}`} onClick={toggleVoice} aria-pressed={voiceState === "listening"} disabled={loading || voiceState === "speaking"}>
              {listening ? <Square size={18} aria-hidden="true" /> : <Mic2 size={20} aria-hidden="true" />}{listening ? "Stop" : "Speak"}
            </button>
            <button type="button" className="btn" onClick={run} aria-busy={loading} disabled={loading || !message.trim()}>{loading ? "Looking it up…" : "Ask Saathi"}</button>
          </div>
          <p className="muted">{capabilities.speech ? "Your recording is sent to the Saathi server to be turned into text." : "Your browser turns speech into text. Chrome sends the sound to Google to do this."}</p>
          <p className="sr" role="status">{listening ? "Listening" : voiceState === "speaking" ? "Reading the answer aloud" : ""}</p>
          {voiceError && <p className="warn" role="alert" aria-live="assertive">{voiceError}</p>}
          {requestError && (
            <div className="warn" role="alert" aria-live="assertive">
              <p><strong>Request not completed.</strong> {requestError}</p>
              <button type="button" className="btn is-quiet" onClick={() => void runAgent(message)} disabled={loading || !message.trim()}>Retry</button>
            </div>
          )}
          {result && (
            <div className="answer">
              <p className="answer-text" lang={/[\u0900-\u097F]/.test(result.reply) ? "hi" : "en"} aria-live="polite" aria-atomic="true">{result.reply}</p>
              {voiceState === "speaking" && <button type="button" className="btn is-quiet" onClick={() => { window.speechSynthesis?.cancel(); setVoiceState("idle"); }}><Volume2 size={20} aria-hidden="true" />Stop reading aloud</button>}
              {sources.map((source, index) => {
                const old = ["stale", "unknown", "future", "demo"].includes(source.freshness_status || "");
                const Icon = old ? AlertTriangle : CheckCircle2;
                return <div className={`source ${old ? "is-old" : ""}`} key={`${source.name}-${index}`}><Icon size={20} aria-hidden="true" /><div><strong>{source.name}</strong><span>{source.freshness_note || "Read from the source just now."}</span><small>{source.freshness_status === "checked" ? "Saved with Saathi, not read live" : source.freshness_status === "demo" ? "Made up for practice" : source.retrieved_at ? `Read on ${new Date(source.retrieved_at).toLocaleString("en-IN")}` : "Not read live"}</small>{source.url && <a href={source.url} target="_blank" rel="noreferrer">View source</a>}</div></div>;
              })}
              {result.offerWork && <button type="button" className="btn" onClick={startWork}>{result.offerWork === "fact" ? "Get this work done" : "Find what is holding it up"}</button>}
              {!sources.length && !result.offerWork && <p className="note">No source is attached to this answer, so do not treat it as a checked fact.</p>}
              {result.correlation_id && <details><summary>Details for support</summary><p className="muted">Reference: {result.correlation_id}</p></details>}
            </div>
          )}
        </section>

        <aside className="card" aria-labelledby="behind-title">
          {trace.length > 0 ? <><h2 id="behind-title">How this was answered</h2>
            <ul className="trace">{trace.map(([label, done]) => <li key={label} className={done ? "is-done" : ""}>{done ? <CheckCircle2 size={20} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}<span>{label}</span></li>)}</ul></>
            : <h2 id="behind-title">Where answers come from</h2>}
          <ul className="facts">
            <li><b>Mandi prices</b><span className="muted">{demoMode ? "Examples" : capabilities.mandi ? "Government market data" : "Not connected"}</span></li>
            <li><b>Weather</b><span className="muted">{demoMode ? "Examples" : "Open-Meteo"}</span></li>
            <li><b>Pensions, Family ID, certificates</b><span className="muted">Checked official pages</span></li>
            <li><b>Farm schemes</b><span className="muted">Saved list, not live</span></li>
          </ul>
          <p className="muted">Asking for a person marks your request, but no volunteer team is connected yet.</p>
          <p>Is something stuck with an office? <Link href="/journey">Get work done</Link> finds what is holding it up.</p>
        </aside>
      </div>

      <div className="stack">
        {capabilities.local_ocr === true ? <LocalDocumentOCR available={capabilities.local_ocr === true} /> : null}
        <div className="card settings">
          <div className="form">
            <h2>Your household</h2>
            <p className="muted">{consentStatus?.memory.granted ? "Memory consent granted" : "Memory consent off"}. Sign in to keep tasks, reminders and things Saathi should remember.</p>
            <div className="row">
              {authStatus.householdReady ? <><span>Unlocked for the phone ending {authStatus.phoneSuffix}</span><button type="button" className="btn is-quiet" onClick={signOut}>Sign out</button></>
                : authStatus.phoneSuffix ? <><Link href="/login" className="btn">Enter household PIN</Link><button type="button" className="btn is-quiet" onClick={signOut}>Sign out</button></>
                : authStatus.loading ? <span className="muted">Checking sign-in…</span>
                : authStatus.configured ? <Link href="/login" className="btn">Sign in with phone</Link>
                : <p className="note">Phone sign-in is not set up on this site yet. Everything above, and Get work done, works without it.</p>}
            </div>
          </div>
          {authStatus.householdReady && <>
        <section aria-labelledby="consent-title">
          <h3 id="consent-title">Permissions</h3>
          <p>Each permission is separate, and all of them start off.</p>
          {authStatus.householdReady && (
            <div className="facts">
              <div className="facts-row">
                <div><strong>Household memory</strong><p>Grant permission for future household-memory storage. The conversation workflow does not yet write memories automatically; revoking this permission purges any stored memory through the database guard.</p><span className="muted" role="status">{consentStatus ? (consentStatus.memory.granted ? "Granted" : "Not granted") : "Loading status…"}</span></div>
                <div className="row"><button type="button" className="btn is-quiet" onClick={() => void updateConsent("memory", true)} disabled={consentBusy || !consentStatus || consentStatus.memory.granted}>Enable memory</button><button type="button" className="btn is-quiet" onClick={() => void updateConsent("memory", false)} disabled={consentBusy || !consentStatus || !consentStatus.memory.granted}>Revoke memory</button></div>
              </div>
              <div className="facts-row">
                <div><strong>Outbound calls</strong><p>Allow explicitly requested follow-up calls. This permission is separate from memory and does not itself place a call.</p><span className="muted" role="status">{consentStatus ? (consentStatus.outbound_calls.granted ? "Granted" : "Not granted") : "Loading status…"}</span></div>
                <div className="row"><button type="button" className="btn is-quiet" onClick={() => void updateConsent("outbound_calls", true)} disabled={consentBusy || !consentStatus || consentStatus.outbound_calls.granted}>Allow calls</button><button type="button" className="btn is-quiet" onClick={() => void updateConsent("outbound_calls", false)} disabled={consentBusy || !consentStatus || !consentStatus.outbound_calls.granted}>Revoke calls</button></div>
              </div>
            </div>
          )}
          {consentMessage && <p role="status" aria-live="polite">{consentMessage}</p>}
          {consentError && <p className="warn" role="alert" aria-live="assertive">{consentError}</p>}
        </section>
        <section aria-labelledby="memories-title">
          <h3 id="memories-title">What Saathi remembers</h3>
          <p>Nothing is extracted from conversations automatically. Only what you write here is saved, and turning the permission off deletes it.</p>
          {consentStatus?.memory.granted !== true ? (
            <div className="note">Memory consent is off. Turn it on under Permissions above before saving anything.</div>
          ) : (
            <>
              <form className="form" onSubmit={saveHouseholdMemory}>
                <div className="split">
                  <div className="field"><label htmlFor="memory-type">Category</label><input id="memory-type" value={memoryType} onChange={(event) => setMemoryType(event.target.value)} maxLength={80} required /></div>
                  <div className="field"><label htmlFor="memory-key">What should be remembered?</label><input id="memory-key" value={memoryKey} onChange={(event) => setMemoryKey(event.target.value)} maxLength={120} placeholder="e.g. preferred crop" required /></div>
                </div>
                <div className="field"><label htmlFor="memory-value">Value</label><textarea id="memory-value" value={memoryValue} onChange={(event) => setMemoryValue(event.target.value)} maxLength={2000} rows={3} placeholder="Write the exact information you want to save" required /></div>
                <button type="submit" className="btn" disabled={memoryBusy || !memoryType.trim() || !memoryKey.trim() || !memoryValue.trim()}>{memoryBusy ? "Saving…" : "Save selected memory"}</button>
              </form>
              {householdMemories === null ? <p className="muted">Loading saved memory…</p> : householdMemories.length === 0 ? <div className="note">No saved memories yet. Only items you add here are stored.</div> : (
                <ul className="facts">
                  {householdMemories.map((memory) => (
                    <li key={memory.memory_id}>
                      <div><span className="muted">{memory.memory_type}</span><strong>{memory.key_name}</strong><p>{memory.value_text}</p><small>Explicitly saved, {memory.updated_at ? new Date(memory.updated_at).toLocaleString() : "time unavailable"}</small></div>
                      <button type="button" className="btn is-quiet" disabled={memoryBusy} aria-label={`Delete saved memory ${memory.key_name}`} onClick={() => void deleteHouseholdMemory(memory.memory_id)}>Delete</button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {memoryMessage && <p role="status" aria-live="polite">{memoryMessage}</p>}
          {memoryError && <p className="warn" role="alert" aria-live="assertive">{memoryError}</p>}
        </section>
        <section aria-labelledby="tasks-title">
          <h3 id="tasks-title">Tasks and reminders</h3>
          <p>Tasks are kept with your household. Reminders appear here on this page, not as a phone call.</p>
          {authStatus.householdReady && (
            <>
              <form className="form" onSubmit={createHouseholdTask}>
                <div className="field"><label htmlFor="household-task-title">New task</label><input id="household-task-title" value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} maxLength={300} placeholder="e.g. Call the agriculture office" required /></div>
                <div className="row">
                  <button type="submit" className="btn" disabled={taskBusy || !taskTitle.trim()}>{taskBusy ? "Saving…" : "Save task"}</button>
                </div>
                {capabilities.reminders_configured === true ? (
                  <div className="field">
                    <label htmlFor="household-task-reminder">Optional in-app reminder (your local time)</label>
                    <input id="household-task-reminder" type="datetime-local" min={taskReminderMin} value={taskReminderAt} onChange={(event) => setTaskReminderAt(event.target.value)} disabled={taskBusy} />
                    <small>No SMS, push notification, or phone call is sent.</small>
                  </div>
                ) : <div className="note">Automatic reminders are disabled until database migration and feature-flag acceptance is complete.</div>}
              </form>
              {capabilities.reminders_configured === true && (
                <div className="form" aria-labelledby="in-app-reminders-title">
                  <div className="row"><h4 id="in-app-reminders-title">In-app reminders</h4><span className="muted">{(householdNotifications || []).filter((item) => !item.read_at).length} unread</span></div>
                  {householdNotifications === null ? <p className="muted">Loading reminders…</p> : householdNotifications.length === 0 ? <p className="note">No reminders yet. Schedule one when you save a task.</p> : (
                    <ul className="facts">
                      {householdNotifications.map((item) => (
                        <li className={item.read_at ? "muted" : ""} key={item.notification_id}>
                          <div><strong>{item.title}</strong><p>{item.body}</p><small>{new Date(item.created_at).toLocaleString()}</small></div>
                          {!item.read_at && <button type="button" className="btn is-quiet" disabled={notificationBusy} onClick={() => void markNotificationRead(item.notification_id)}>Mark read</button>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {notificationError && <p className="warn" role="alert" aria-live="assertive">{notificationError}</p>}
                </div>
              )}
              {householdTasks === null ? <p className="muted">Loading saved tasks…</p> : householdTasks.length === 0 ? <div className="note">No open tasks yet. Add a task above to keep it with this household.</div> : (
                <ul className="facts">
                  {householdTasks.map((task) => (
                    <li key={task.task_id}>
                      <div><strong>{task.title}</strong>{task.missing_items.length > 0 && <p>Still needed: {task.missing_items.join(", ")}</p>}{task.scheduled_callback && <small>Reminder: {new Date(task.scheduled_callback).toLocaleString()}</small>}</div>
                      <div className="row"><button type="button" className="btn is-quiet" disabled={taskBusy} onClick={() => void updateHouseholdTaskStatus(task.task_id, "completed")}>Mark complete</button><button type="button" className="btn is-quiet" disabled={taskBusy} onClick={() => void updateHouseholdTaskStatus(task.task_id, "cancelled")}>Cancel task</button></div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {taskMessage && <p role="status" aria-live="polite">{taskMessage}</p>}
          {taskError && <p className="warn" role="alert" aria-live="assertive">{taskError}</p>}
        </section>
          </>}
          {!authStatus.householdReady && consentError && <p className="warn" role="alert" aria-live="assertive">{consentError}</p>}
        </div>
      </div>
    </main>
  );
}
