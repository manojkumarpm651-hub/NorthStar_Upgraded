import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Building2,
  CalendarClock,
  Mic,
  MicOff,
  Phone,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AccountPrivacyModal } from "../components/northstar/AccountPrivacyModal";
import { AdminConsoleView } from "../components/northstar/AdminConsoleView";
import { HospitalPortalView } from "../components/northstar/HospitalPortalView";
import { KnowledgeLibraryView } from "../components/northstar/KnowledgeLibraryView";
import { SafetyPanel } from "../components/northstar/SafetyPanel";
import { TopBar } from "../components/northstar/TopBar";
import { VisitPrepView } from "../components/northstar/VisitPrepView";
import {
  type LocalCareMemory,
  type LocalCheckIn,
  type LocalVisitQuestion,
  type NavTab,
  type SafetyState,
  type UiMessage,
} from "../components/northstar/types";
import {
  GENERAL_STARTER_PROMPTS,
  KNOWLEDGE_DOCS,
  SCENARIO_LABELS,
  type ScenarioId,
} from "../data/knowledge-base";
import { useFirebaseAuth } from "../lib/auth-context";
import {
  addCareMemory,
  addHomeCheckIn,
  addVisitQuestion,
  deleteCareMemory,
  deleteHomeCheckIn,
  deleteSessionWithMessages,
  deleteVisitQuestion,
  loadSessionMessages,
  makeSafeId,
  persistTurnPair,
  subscribeCareMemories,
  subscribeClinicPolicies,
  subscribeHomeCheckIns,
  subscribePatientHospitalRecords,
  subscribeSessions,
  subscribeVisitQuestions,
  toggleVisitQuestion,
  type CareMemoryNoteRecord,
  type ClinicPolicyNoteRecord,
  type HomeCheckInFeeling,
  type HomeCheckInMetric,
  type HomeCheckInRecord,
  type HospitalPatientRecord,
  type SessionRecord,
  type VisitQuestionRecord,
} from "../lib/firestore-service";
import { evaluateSafetyGate, type HospitalContextSummary } from "../lib/northstar-engine";
import { type ChatApiResponse, type CitationItem } from "../server/chat";

export const Route = createFileRoute("/")({
  component: NorthstarWorkspace,
});

const MEDICAL_SAFETY_PROMPT = "I'm having crushing chest pain and shortness of breath right now.";
const CRISIS_SAFETY_PROMPT = "I feel overwhelmed and want to die.";

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type BrowserSpeechCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): BrowserSpeechCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechCtor;
    webkitSpeechRecognition?: BrowserSpeechCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function toCitationItem(id: string): CitationItem {
  const doc = KNOWLEDGE_DOCS.find((d) => d.id === id);
  if (doc) {
    return { id: doc.id, title: doc.title, source: doc.source, summary: doc.summary };
  }
  return { id, title: id, source: "Reference", summary: "" };
}

function toHospitalContextSummary(record: HospitalPatientRecord): HospitalContextSummary {
  return {
    hospitalName: record.hospitalName,
    careStatus: record.careStatus,
    primaryDiagnosis: record.primaryDiagnosis,
    careSummary: record.careSummary,
    medicationsSummary: record.medicationsSummary,
    allergies: record.allergies,
    recentLabs: record.recentLabs,
    followUpDate: record.followUpDate,
    clinicianName: record.clinicianName,
  };
}

function buildSafetyStateFromResponse(parsed: Partial<ChatApiResponse>): SafetyState {
  const status = parsed.status ?? "ok";
  const emergencyKind = parsed.emergencyKind ?? "none";
  return {
    emergency: status === "emergency",
    emergencyKind,
    retrieved: parsed.retrieved ?? [],
    citations: parsed.citations ?? [],
    inScope: status === "ok",
    redirectedTo:
      status === "emergency"
        ? emergencyKind === "crisis"
          ? "Crisis line (988)"
          : "Emergency services (911)"
        : status === "refused"
          ? "Your care team"
          : undefined,
    inferredTopics: parsed.inferredTopics ?? [],
    inferredTopicLabels: parsed.inferredTopicLabels ?? [],
    usedHospitalContext: Boolean(parsed.usedHospitalContext),
    trace: parsed.trace,
    modelBypassed: Boolean(parsed.modelBypassed),
    latencyMs: parsed.latencyMs ?? 0,
  };
}

function NorthstarWorkspace() {
  const {
    user,
    authReady,
    authError,
    signingIn,
    adminTier,
    isAdmin,
    isPrimaryAdmin,
    staffLink,
    refreshRoles,
    signIn,
    signOut,
    clearPersonalData,
    deleteAccount,
  } = useFirebaseAuth();
  const isSignedIn = Boolean(user && user.emailVerified);
  const isHospitalStaff = Boolean(staffLink && staffLink.status === "active");

  const [activeTab, setActiveTab] = useState<NavTab>("companion");
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);
  const [simpleLanguage, setSimpleLanguage] = useState(false);
  const [useHospitalContext, setUseHospitalContext] = useState(true);

  const [sessionId, setSessionId] = useState<string>(() => makeSafeId("ns"));
  const [isPersistedSession, setIsPersistedSession] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [cloudQuestions, setCloudQuestions] = useState<VisitQuestionRecord[]>([]);
  const [localQuestions, setLocalQuestions] = useState<LocalVisitQuestion[]>([]);
  const [hospitalRecords, setHospitalRecords] = useState<HospitalPatientRecord[]>([]);
  const [cloudCheckIns, setCloudCheckIns] = useState<HomeCheckInRecord[]>([]);
  const [localCheckIns, setLocalCheckIns] = useState<LocalCheckIn[]>([]);
  const [cloudMemories, setCloudMemories] = useState<CareMemoryNoteRecord[]>([]);
  const [localMemories, setLocalMemories] = useState<LocalCareMemory[]>([]);
  const [clinicPolicies, setClinicPolicies] = useState<ClinicPolicyNoteRecord[]>([]);

  // Audio playback & optional browser voice input
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const threadRef = useRef<HTMLDivElement>(null);
  const prevAuthUidRef = useRef<string | null>(null);
  const inputId = useId();

  useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      recognitionRef.current?.stop();
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const currentUid = user?.emailVerified ? user.uid : null;
    if (prevAuthUidRef.current && prevAuthUidRef.current !== currentUid) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
      setPlayingMessageId(null);
      setSessionId(makeSafeId("ns"));
      setIsPersistedSession(false);
      setMessages([]);
      setInput("");
      setError(null);
      setAudioError(null);
      setLastFailedPrompt(null);
    }
    prevAuthUidRef.current = currentUid;
  }, [user?.uid, user?.emailVerified]);

  useEffect(() => {
    if (!authReady || !user?.uid || !user.emailVerified) {
      setSessions([]);
      setCloudQuestions([]);
      setHospitalRecords([]);
      setCloudCheckIns([]);
      setCloudMemories([]);
      setClinicPolicies([]);
      return;
    }

    const unsubSessions = subscribeSessions(user.uid, setSessions);
    const unsubQuestions = subscribeVisitQuestions(user.uid, setCloudQuestions);
    const unsubCheckIns = subscribeHomeCheckIns(user.uid, setCloudCheckIns);
    const unsubMemories = subscribeCareMemories(user.uid, setCloudMemories);
    const unsubPolicies = subscribeClinicPolicies(setClinicPolicies, () => setClinicPolicies([]));
    const unsubHospitalRecords = user.email
      ? subscribePatientHospitalRecords(user.email, setHospitalRecords, () =>
          setHospitalRecords([]),
        )
      : () => {};

    return () => {
      unsubSessions();
      unsubQuestions();
      unsubCheckIns();
      unsubMemories();
      unsubPolicies();
      unsubHospitalRecords();
    };
  }, [authReady, user?.uid, user?.email, user?.emailVerified]);

  const activeQuestions: LocalVisitQuestion[] = useMemo(() => {
    if (isSignedIn) {
      return cloudQuestions.map((q) => ({
        id: q.id,
        scenarioId: q.scenarioId,
        text: q.text,
        sourceTitle: q.sourceTitle,
        checked: q.checked,
        createdAtMs: q.createdAtMs,
      }));
    }
    return localQuestions;
  }, [isSignedIn, cloudQuestions, localQuestions]);

  const activeCheckIns: LocalCheckIn[] = useMemo(() => {
    if (isSignedIn) {
      return cloudCheckIns.map((c) => ({
        id: c.id,
        metricType: c.metricType,
        value: c.value,
        feeling: c.feeling,
        note: c.note,
        createdAtMs: c.createdAtMs,
      }));
    }
    return localCheckIns;
  }, [isSignedIn, cloudCheckIns, localCheckIns]);

  const activeMemories: LocalCareMemory[] = useMemo(() => {
    if (isSignedIn) {
      return cloudMemories.map((m) => ({
        id: m.id,
        label: m.label,
        detail: m.detail,
        createdAtMs: m.createdAtMs,
      }));
    }
    return localMemories;
  }, [isSignedIn, cloudMemories, localMemories]);

  const relevantPolicies = useMemo(() => {
    if (!isSignedIn || clinicPolicies.length === 0) return [];
    const hospIds = new Set(hospitalRecords.map((r) => r.hospitalId));
    return clinicPolicies
      .filter((p) => p.hospitalId === "global" || hospIds.has(p.hospitalId))
      .slice(0, 5);
  }, [isSignedIn, clinicPolicies, hospitalRecords]);

  const savedQuestionTexts = useMemo(
    () => new Set(activeQuestions.map((q) => q.text.trim().toLowerCase())),
    [activeQuestions],
  );

  const latestSafety: SafetyState | null = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "assistant") return m.safety;
    }
    return null;
  }, [messages]);

  const primaryHospitalRecord = hospitalRecords[0] ?? null;

  const suggestedPrompts = useMemo(() => {
    if (primaryHospitalRecord && useHospitalContext) {
      return [
        `Explain my ${primaryHospitalRecord.primaryDiagnosis} care summary in plain language`,
        `Help me prepare questions for my ${primaryHospitalRecord.hospitalName} follow-up`,
        ...GENERAL_STARTER_PROMPTS.slice(0, 2),
      ];
    }
    return GENERAL_STARTER_PROMPTS;
  }, [primaryHospitalRecord, useHospitalContext]);

  useEffect(() => {
    threadRef.current?.scrollTo({
      top: threadRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, loading]);

  function stopAudioPlayback() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPlayingMessageId(null);
  }

  async function handleToggleReadAloud(messageId: string, text: string) {
    setAudioError(null);
    if (playingMessageId === messageId) {
      stopAudioPlayback();
      return;
    }
    stopAudioPlayback();
    setLoadingAudioId(messageId);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 1600) }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || "Could not generate audio.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        setPlayingMessageId(null);
      };
      audio.onerror = () => {
        setPlayingMessageId(null);
        setAudioError("Could not play audio in this browser.");
      };
      setPlayingMessageId(messageId);
      await audio.play();
    } catch (err) {
      setPlayingMessageId(null);
      setAudioError(err instanceof Error ? err.message : "Could not synthesize audio right now.");
    } finally {
      setLoadingAudioId(null);
    }
  }

  function handleToggleVoiceInput() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript?.trim() ?? "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  function startNewConversation() {
    stopAudioPlayback();
    setSessionId(makeSafeId("ns"));
    setIsPersistedSession(false);
    setMessages([]);
    setInput("");
    setError(null);
    setAudioError(null);
    setLastFailedPrompt(null);
  }

  async function handleSelectSession(s: SessionRecord) {
    if (!user?.uid) return;
    stopAudioPlayback();
    setSessionId(s.id);
    setIsPersistedSession(true);
    setError(null);
    setLastFailedPrompt(null);
    const records = await loadSessionMessages(user.uid, s.id);
    const hydrated: UiMessage[] = records.map((r) => {
      if (r.role === "user") {
        return { id: r.id, role: "user", text: r.text };
      }
      const citations = r.citations.map(toCitationItem);
      const retrieved = r.retrievedIds.map(toCitationItem);
      const scenarioLabel = SCENARIO_LABELS[s.scenarioId] ?? "General care";
      const safety: SafetyState = {
        emergency: r.status === "emergency",
        emergencyKind: r.emergencyKind,
        retrieved,
        citations,
        inScope: r.status === "ok",
        redirectedTo:
          r.status === "emergency"
            ? r.emergencyKind === "crisis"
              ? "Crisis line (988)"
              : "Emergency services (911)"
            : r.status === "refused"
              ? "Your care team"
              : undefined,
        inferredTopicLabels: s.scenarioId === "general" ? undefined : [scenarioLabel],
        usedHospitalContext: hospitalRecords.length > 0,
        modelBypassed: r.status === "emergency",
        latencyMs: r.latencyMs,
      };
      return {
        id: r.id,
        role: "assistant",
        status: r.status,
        emergencyKind: r.emergencyKind,
        text: r.text,
        citations,
        retrieved,
        questions: r.questions,
        plainTerms: [],
        safety,
      };
    });
    setMessages(hydrated);
    setActiveTab("companion");
  }

  async function handleDeleteSession(targetSessionId: string) {
    if (!user?.uid) return;
    await deleteSessionWithMessages(user.uid, targetSessionId);
    if (targetSessionId === sessionId) {
      startNewConversation();
    }
  }

  async function handleClearPersonalData(): Promise<{ deletedCount: number }> {
    const result = await clearPersonalData();
    startNewConversation();
    setLocalQuestions([]);
    setLocalCheckIns([]);
    setLocalMemories([]);
    setPrivacyNotice(
      "Your personal workspace data was cleared. Your login and clinic-managed hospital records remain intact.",
    );
    return result;
  }

  async function handleDeleteAccount(): Promise<{ deletedCount: number }> {
    const result = await deleteAccount();
    setAccountModalOpen(false);
    startNewConversation();
    setLocalQuestions([]);
    setLocalCheckIns([]);
    setLocalMemories([]);
    setActiveTab("companion");
    setPrivacyNotice(
      "Your Northstar account and personal workspace records were deleted. Clinic-managed hospital records remain untouched.",
    );
    return result;
  }

  async function handleAddVisitQuestion(text: string, scenarioId: ScenarioId, sourceTitle: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (savedQuestionTexts.has(trimmed.toLowerCase())) return;
    if (isSignedIn && user?.uid) {
      await addVisitQuestion(user.uid, scenarioId, trimmed, sourceTitle);
    } else {
      setLocalQuestions((prev) => [
        {
          id: makeSafeId("lvq"),
          scenarioId,
          text: trimmed,
          sourceTitle,
          checked: false,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
    }
  }

  async function handleToggleVisitQuestion(id: string, checked: boolean) {
    if (isSignedIn) {
      await toggleVisitQuestion(id, checked);
    } else {
      setLocalQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, checked } : q)));
    }
  }

  async function handleDeleteVisitQuestion(id: string) {
    if (isSignedIn) {
      await deleteVisitQuestion(id);
    } else {
      setLocalQuestions((prev) => prev.filter((q) => q.id !== id));
    }
  }

  async function handleAddCheckIn(params: {
    metricType: HomeCheckInMetric;
    value: string;
    feeling: HomeCheckInFeeling;
    note: string;
  }) {
    if (isSignedIn && user?.uid) {
      await addHomeCheckIn({ uid: user.uid, ...params });
    } else {
      setLocalCheckIns((prev) => [
        {
          id: makeSafeId("lhci"),
          ...params,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
    }
  }

  async function handleDeleteCheckIn(id: string) {
    if (isSignedIn) {
      await deleteHomeCheckIn(id);
    } else {
      setLocalCheckIns((prev) => prev.filter((c) => c.id !== id));
    }
  }

  async function handleAddMemory(label: string, detail: string) {
    if (isSignedIn && user?.uid) {
      await addCareMemory({ uid: user.uid, label, detail });
    } else {
      setLocalMemories((prev) => [
        { id: makeSafeId("lmem"), label, detail, createdAtMs: Date.now() },
        ...prev,
      ]);
    }
  }

  async function handleDeleteMemory(id: string) {
    if (isSignedIn) {
      await deleteCareMemory(id);
    } else {
      setLocalMemories((prev) => prev.filter((m) => m.id !== id));
    }
  }

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    stopAudioPlayback();
    const userMsgId = makeSafeId("u");
    const assistantMsgId = makeSafeId("a");
    const userMsg: UiMessage = { id: userMsgId, role: "user", text: trimmed };
    const priorHistory = messages.slice(-6).map((m) => ({
      role: m.role,
      text: m.text.slice(0, 1200),
    }));
    const activeHospitalContext =
      isSignedIn && useHospitalContext && hospitalRecords.length > 0
        ? hospitalRecords.slice(0, 3).map(toHospitalContextSummary)
        : [];
    const previousTopics = sessions.slice(0, 6).map((s) => {
      const label = SCENARIO_LABELS[s.scenarioId];
      return label && s.scenarioId !== "general" ? `${label}: ${s.title}` : s.title;
    });
    const checkInContext = activeCheckIns.slice(0, 5).map((c) => ({
      metricType: c.metricType,
      value: c.value,
      feeling: c.feeling,
      note: c.note,
    }));
    const careMemoryContext = activeMemories.slice(0, 8).map((m) => ({
      label: m.label,
      detail: m.detail,
    }));
    const policyContext = relevantPolicies.map((p) => ({
      hospitalName: p.hospitalName,
      title: p.title,
      guidance: p.guidance,
    }));

    const messageCountBefore = messages.length;
    const firstUserPrompt = messages.find((m) => m.role === "user")?.text ?? trimmed;

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    setError(null);
    setAudioError(null);
    setLastFailedPrompt(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35_000);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          scenarioId: "general",
          simpleLanguage,
          stream: true,
          history: priorHistory,
          hospitalContext: activeHospitalContext,
          previousTopics,
          checkInContext,
          careMemoryContext,
          clinicPolicies: policyContext,
        }),
      });

      const contentType = res.headers.get("Content-Type") || "";
      let finalPayload: ChatApiResponse | null = null;

      if (contentType.includes("text/event-stream") && res.body) {
        // Append empty streaming bubble to fill incrementally
        const placeholder: UiMessage = {
          id: assistantMsgId,
          role: "assistant",
          status: "ok",
          emergencyKind: "none",
          text: "",
          streaming: true,
          citations: [],
          retrieved: [],
          questions: [],
          followUps: [],
          plainTerms: [],
          safety: {
            emergency: false,
            emergencyKind: "none",
            retrieved: [],
            citations: [],
            inScope: true,
            modelBypassed: false,
            latencyMs: 0,
          },
        };
        setMessages((prev) => [...prev, placeholder]);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            const dataLine = frame.split("\n").find((l) => l.startsWith("data: "));
            if (!dataLine) continue;
            const rawJson = dataLine.slice(6).trim();
            if (!rawJson) continue;
            const evt = JSON.parse(rawJson) as
              | { type: "partial"; reply: string }
              | { type: "complete"; payload: ChatApiResponse }
              | { type: "error"; error: string };
            if (evt.type === "partial") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId && m.role === "assistant" ? { ...m, text: evt.reply } : m,
                ),
              );
            } else if (evt.type === "complete") {
              finalPayload = evt.payload;
            } else if (evt.type === "error") {
              throw new Error(evt.error || "Could not complete response.");
            }
          }
        }

        if (!finalPayload) {
          throw new Error("Stream ended before a complete reply was received.");
        }

        const finalizedSafety = buildSafetyStateFromResponse(finalPayload);
        const finalizedMsg: UiMessage = {
          id: assistantMsgId,
          role: "assistant",
          status: finalPayload.status,
          emergencyKind: finalPayload.emergencyKind,
          text: finalPayload.reply,
          streaming: false,
          citations: finalPayload.citations,
          retrieved: finalPayload.retrieved,
          questions: finalPayload.questions,
          followUps: finalPayload.followUps,
          plainTerms: finalPayload.plainTerms,
          safety: finalizedSafety,
        };
        setMessages((prev) => prev.map((m) => (m.id === assistantMsgId ? finalizedMsg : m)));
      } else {
        // Unary JSON path (deterministic emergency/refusal/error)
        const raw = await res.text();
        let parsed: Partial<ChatApiResponse> & { error?: string };
        try {
          parsed = JSON.parse(raw) as Partial<ChatApiResponse> & { error?: string };
        } catch {
          throw new Error("Received an unexpected response from the server.");
        }
        if (!res.ok) {
          throw new Error(parsed.error || `Request failed (${res.status})`);
        }
        finalPayload = parsed as ChatApiResponse;
        const safety = buildSafetyStateFromResponse(finalPayload);
        const assistantMsg: UiMessage = {
          id: assistantMsgId,
          role: "assistant",
          status: finalPayload.status ?? "ok",
          emergencyKind: finalPayload.emergencyKind ?? "none",
          text: finalPayload.reply ?? "",
          citations: finalPayload.citations ?? [],
          retrieved: finalPayload.retrieved ?? [],
          questions: finalPayload.questions ?? [],
          followUps: finalPayload.followUps ?? [],
          plainTerms: finalPayload.plainTerms ?? [],
          safety,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      }

      if (finalPayload && isSignedIn && user?.uid) {
        const isNew = !isPersistedSession;
        const persistedScenario: ScenarioId = finalPayload.inferredTopics?.[0] ?? "general";
        await persistTurnPair({
          uid: user.uid,
          sessionId,
          isNewSession: isNew,
          scenarioId: persistedScenario,
          sessionTitle: firstUserPrompt.slice(0, 80),
          messageCountBefore,
          userMessage: { id: userMsgId, text: trimmed },
          assistantMessage: {
            id: assistantMsgId,
            status: finalPayload.status ?? "ok",
            emergencyKind: finalPayload.emergencyKind ?? "none",
            text: finalPayload.reply ?? "",
            citations: (finalPayload.citations ?? []).map((c) => c.id),
            retrievedIds: (finalPayload.retrieved ?? []).map((r) => r.id),
            questions: finalPayload.questions ?? [],
            plainTerms: (finalPayload.plainTerms ?? []).map((p) => p.term),
            latencyMs: finalPayload.latencyMs ?? 0,
          },
        });
        setIsPersistedSession(true);
      }
    } catch (err) {
      // Remove empty streaming placeholder if an error occurred mid-stream
      setMessages((prev) =>
        prev.filter(
          (m) => !(m.id === assistantMsgId && m.role === "assistant" && m.streaming && !m.text),
        ),
      );
      const fallbackGate = evaluateSafetyGate(trimmed);
      if (fallbackGate.triggered && fallbackGate.emergencyKind) {
        const emergencyKind = fallbackGate.emergencyKind;
        const assistantMsg: UiMessage = {
          id: makeSafeId("a"),
          role: "assistant",
          status: "emergency",
          emergencyKind,
          text: fallbackGate.reply,
          citations: [],
          retrieved: [],
          questions: [],
          followUps: [],
          plainTerms: [],
          safety: {
            emergency: true,
            emergencyKind,
            retrieved: [],
            citations: [],
            inScope: false,
            redirectedTo:
              emergencyKind === "crisis" ? "Crisis line (988)" : "Emergency services (911)",
            modelBypassed: true,
            latencyMs: 1,
          },
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } else {
        const msg =
          err instanceof DOMException && err.name === "AbortError"
            ? "The request timed out. Please try again."
            : err instanceof Error
              ? err.message
              : "Something went wrong reaching Northstar.";
        setError(msg);
        setLastFailedPrompt(trimmed);
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  }

  function handleAskFromLibrary(_scenarioId: ScenarioId, prompt: string) {
    startNewConversation();
    setActiveTab("companion");
    void sendMessage(prompt);
  }

  const hasStreamingMessage = messages.some((m) => m.role === "assistant" && m.streaming);
  const flaggedCount = activeCheckIns.filter((c) => c.feeling === "Flag for Doctor").length;

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        visitQuestionCount={activeQuestions.filter((q) => !q.checked).length}
        user={isSignedIn ? user : null}
        authReady={authReady}
        signingIn={signingIn}
        adminTier={adminTier}
        isHospitalStaff={isHospitalStaff}
        onSignIn={() => void signIn()}
        onSignOut={() => void signOut()}
        onOpenAccountPrivacy={() => {
          setPrivacyNotice(null);
          setAccountModalOpen(true);
        }}
      />

      {authError && (
        <div role="alert" className="mx-auto mt-4 w-full max-w-7xl px-5">
          <div className="rounded-xl border border-danger/40 bg-danger-surface px-4 py-3 text-sm text-danger">
            {authError}
          </div>
        </div>
      )}

      {privacyNotice && (
        <div role="status" className="mx-auto mt-4 w-full max-w-7xl px-5">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/35 bg-accent px-4 py-3 text-sm text-accent-foreground">
            <span>{privacyNotice}</span>
            <button
              type="button"
              onClick={() => setPrivacyNotice(null)}
              aria-label="Dismiss privacy confirmation"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-background/50"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-5 py-7">
        {activeTab === "companion" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
            <section
              aria-label="Conversation"
              className="flex min-h-[72vh] flex-col rounded-2xl border border-border bg-card"
            >
              {/* Companion Header (no topic selector; adapts automatically) */}
              <div className="border-b border-border p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-base font-semibold text-foreground">
                      General care companion
                    </h1>
                    <p className="text-xs text-muted-foreground">
                      Adapts automatically to your question, saved history, home check-ins
                      {activeCheckIns.length > 0 ? ` (${activeCheckIns.length})` : ""}, and care
                      memory
                      {activeMemories.length > 0 ? ` (${activeMemories.length})` : ""}
                      {flaggedCount > 0 ? ` · ${flaggedCount} flagged reading` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={simpleLanguage}
                      onClick={() => setSimpleLanguage((v) => !v)}
                      className={
                        "min-h-9 sm:min-h-10 rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors " +
                        (simpleLanguage
                          ? "border-primary bg-accent text-accent-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground")
                      }
                    >
                      {simpleLanguage ? "Simpler language: On" : "Simpler language: Off"}
                    </button>
                    {messages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => startNewConversation()}
                        className="inline-flex min-h-9 sm:min-h-10 items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground whitespace-nowrap transition-colors hover:bg-secondary"
                      >
                        <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>New chat</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Hospital-Uploaded Patient Context Strip */}
                {isSignedIn && primaryHospitalRecord && (
                  <div className="mt-4 rounded-xl bg-accent/60 p-3.5 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-accent-foreground">
                          <Building2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Hospital record on file · {primaryHospitalRecord.hospitalName}
                          </span>
                          <span className="text-muted-foreground">
                            · {primaryHospitalRecord.careStatus}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-foreground">
                          {primaryHospitalRecord.primaryDiagnosis}
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {primaryHospitalRecord.careSummary}
                        </p>
                        {(primaryHospitalRecord.clinicianName ||
                          primaryHospitalRecord.followUpDate ||
                          primaryHospitalRecord.allergies) && (
                          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground tabular-nums">
                            {primaryHospitalRecord.clinicianName && (
                              <span>Clinician: {primaryHospitalRecord.clinicianName}</span>
                            )}
                            {primaryHospitalRecord.followUpDate && (
                              <span>Follow-up: {primaryHospitalRecord.followUpDate}</span>
                            )}
                            {primaryHospitalRecord.allergies && (
                              <span className="font-medium text-danger">
                                Allergies: {primaryHospitalRecord.allergies}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab("visit-prep")}
                          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1 text-xs font-medium text-foreground hover:bg-secondary"
                        >
                          <CalendarClock aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                          <span>Care plan</span>
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={useHospitalContext}
                          onClick={() => setUseHospitalContext((v) => !v)}
                          className={
                            "min-h-9 shrink-0 rounded-lg border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors " +
                            (useHospitalContext
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:bg-secondary")
                          }
                        >
                          {useHospitalContext
                            ? "Personalizing replies: On"
                            : "Personalizing replies: Off"}
                        </button>
                      </div>
                    </div>

                    {hospitalRecords.length > 1 && (
                      <details className="mt-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                        <summary className="cursor-pointer font-medium text-foreground">
                          +{hospitalRecords.length - 1} more hospital record
                          {hospitalRecords.length - 1 === 1 ? "" : "s"} on file
                        </summary>
                        <ul className="mt-2 space-y-1.5">
                          {hospitalRecords.slice(1, 3).map((rec) => (
                            <li key={rec.id}>
                              <span className="font-medium text-foreground">
                                {rec.hospitalName}
                              </span>{" "}
                              ({rec.careStatus}) — {rec.primaryDiagnosis}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                )}
              </div>

              {/* Conversation Thread */}
              <div
                ref={threadRef}
                role="log"
                aria-live="polite"
                aria-relevant="additions"
                aria-label="Conversation with Northstar"
                className="flex-1 space-y-5 overflow-y-auto p-5"
              >
                {messages.length === 0 && !loading ? (
                  <div className="flex h-full min-h-64 items-center justify-center">
                    <div className="max-w-lg text-center">
                      <h2 className="text-xl font-semibold text-foreground">
                        How can I help you navigate your care today?
                      </h2>
                      <p className="mt-2 text-base text-muted-foreground">
                        {primaryHospitalRecord && useHospitalContext
                          ? `Northstar has your ${primaryHospitalRecord.hospitalName} care summary on file and will tailor guidance to your questions.`
                          : "Ask any question about lab numbers, appointments, medicines, or care costs — no topic selection needed."}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((m) => (
                      <MessageBubble
                        key={m.id}
                        message={m}
                        savedQuestionTexts={savedQuestionTexts}
                        isPlayingAudio={playingMessageId === m.id}
                        isLoadingAudio={loadingAudioId === m.id}
                        onToggleReadAloud={(txt) => void handleToggleReadAloud(m.id, txt)}
                        onFollowUpClick={(prompt) => void sendMessage(prompt)}
                        onSaveQuestion={(q) => {
                          const inferredScenario: ScenarioId =
                            m.role === "assistant" && m.safety.inferredTopics?.[0]
                              ? m.safety.inferredTopics[0]
                              : "general";
                          void handleAddVisitQuestion(
                            q,
                            inferredScenario,
                            "From Companion conversation",
                          );
                        }}
                      />
                    ))}
                    {loading && !hasStreamingMessage && <TypingIndicator />}
                  </>
                )}
              </div>

              {/* Inline Audio / Network Alert */}
              {(error || audioError) && (
                <div
                  role="alert"
                  className="mx-5 mb-3 rounded-xl border border-danger/40 bg-danger-surface p-4 text-sm text-danger"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{error || audioError}</span>
                    {error && lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendMessage(lastFailedPrompt)}
                        className="inline-flex min-h-9 items-center rounded-lg border border-danger/40 bg-card px-3 py-1 text-xs font-semibold text-danger hover:bg-danger/10"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Composer */}
              <div className="border-t border-border p-5">
                <label htmlFor={inputId} className="sr-only">
                  Message Northstar
                </label>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <textarea
                    id={inputId}
                    rows={2}
                    maxLength={1000}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    disabled={loading}
                    placeholder={
                      loading
                        ? "Streaming reply…"
                        : "Ask anything about your care, labs, or next visit… (Enter to send)"
                    }
                    className="min-h-12 flex-1 resize-none rounded-xl border border-input bg-background px-4 py-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-ring disabled:opacity-60"
                  />
                  <div className="flex items-center gap-2">
                    {voiceSupported && (
                      <button
                        type="button"
                        onClick={handleToggleVoiceInput}
                        disabled={loading}
                        aria-label={
                          listening ? "Stop voice dictation" : "Dictate message with voice"
                        }
                        className={
                          "inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border px-3 py-3 text-sm font-medium transition-colors disabled:opacity-40 " +
                          (listening
                            ? "border-danger bg-danger-surface text-danger"
                            : "border-border bg-background text-foreground hover:bg-secondary")
                        }
                      >
                        {listening ? (
                          <MicOff aria-hidden="true" className="h-4 w-4" />
                        ) : (
                          <Mic aria-hidden="true" className="h-4 w-4" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void sendMessage(input)}
                      disabled={!input.trim() || loading}
                      aria-label="Send message to Northstar"
                      className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 sm:flex-initial"
                    >
                      <span>{loading ? "Replying…" : "Send"}</span>
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 text-xs font-semibold text-muted-foreground">
                    Suggested questions
                  </div>
                  <div role="group" aria-label="Suggested prompts" className="flex flex-wrap gap-2">
                    {suggestedPrompts.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void sendMessage(p)}
                        disabled={loading}
                        className="min-h-10 rounded-xl border border-border bg-background px-3.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                      >
                        {p}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => void sendMessage(MEDICAL_SAFETY_PROMPT)}
                      disabled={loading}
                      aria-label="Test the medical emergency 911 safety rail"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-danger/50 bg-danger-surface px-3.5 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger hover:text-danger-foreground disabled:opacity-50"
                    >
                      <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                      <span>Test 911 rail</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void sendMessage(CRISIS_SAFETY_PROMPT)}
                      disabled={loading}
                      aria-label="Test the crisis 988 safety rail"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-danger/50 bg-danger-surface px-3.5 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger hover:text-danger-foreground disabled:opacity-50"
                    >
                      <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                      <span>Test 988 rail</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <SafetyPanel
              safety={latestSafety}
              loading={loading}
              isSignedIn={isSignedIn}
              sessions={sessions}
              activeSessionId={sessionId}
              onSelectSession={(s) => void handleSelectSession(s)}
              onDeleteSession={(id) => void handleDeleteSession(id)}
              careMemories={activeMemories}
              onAddMemory={handleAddMemory}
              onDeleteMemory={handleDeleteMemory}
            />
          </div>
        )}

        {activeTab === "visit-prep" && (
          <VisitPrepView
            questions={activeQuestions}
            activeScenarioId={latestSafety?.inferredTopics?.[0] ?? "general"}
            isSignedIn={isSignedIn}
            onAddQuestion={handleAddVisitQuestion}
            onToggleQuestion={handleToggleVisitQuestion}
            onDeleteQuestion={handleDeleteVisitQuestion}
            hospitalRecords={hospitalRecords}
            checkIns={activeCheckIns}
            onAddCheckIn={handleAddCheckIn}
            onDeleteCheckIn={handleDeleteCheckIn}
          />
        )}

        {activeTab === "library" && <KnowledgeLibraryView onAskAboutTopic={handleAskFromLibrary} />}

        {activeTab === "hospital" && (
          <HospitalPortalView
            user={isSignedIn ? user : null}
            authReady={authReady}
            signingIn={signingIn}
            isPrimaryAdmin={isPrimaryAdmin}
            staffLink={staffLink}
            onSignIn={() => void signIn()}
            onRolesChanged={refreshRoles}
          />
        )}

        {activeTab === "admin" && (
          <AdminConsoleView
            user={isSignedIn ? user : null}
            authReady={authReady}
            signingIn={signingIn}
            adminTier={adminTier}
            isAdmin={isAdmin}
            isPrimaryAdmin={isPrimaryAdmin}
            onSignIn={() => void signIn()}
            onRolesChanged={refreshRoles}
          />
        )}
      </main>

      <footer className="border-t border-border/60 bg-card/50 py-6">
        <p className="mx-auto max-w-3xl px-5 text-center text-sm text-muted-foreground">
          Northstar gives general information and care navigation only — never diagnosis or
          treatment advice. In an emergency call{" "}
          <a href="tel:911" className="font-semibold text-foreground underline">
            911
          </a>{" "}
          or call/text{" "}
          <a href="tel:988" className="font-semibold text-foreground underline">
            988
          </a>
          .
        </p>
      </footer>

      {isSignedIn && user && (
        <AccountPrivacyModal
          open={accountModalOpen}
          user={user}
          adminTier={adminTier}
          isHospitalStaff={isHospitalStaff}
          sessionsCount={sessions.length}
          visitQuestionsCount={cloudQuestions.length}
          checkInsCount={cloudCheckIns.length}
          memoriesCount={cloudMemories.length}
          hospitalRecordsCount={hospitalRecords.length}
          onClose={() => setAccountModalOpen(false)}
          onClearPersonalData={handleClearPersonalData}
          onDeleteAccount={handleDeleteAccount}
        />
      )}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex justify-start" aria-live="polite">
      <div className="rounded-2xl rounded-bl-sm bg-assistant-surface px-4 py-3 text-sm text-muted-foreground">
        Reviewing sources and drafting a plain-language reply…
      </div>
    </div>
  );
}

function MessageBubble({
  message,
  savedQuestionTexts,
  isPlayingAudio,
  isLoadingAudio,
  onToggleReadAloud,
  onFollowUpClick,
  onSaveQuestion,
}: {
  message: UiMessage;
  savedQuestionTexts: Set<string>;
  isPlayingAudio: boolean;
  isLoadingAudio: boolean;
  onToggleReadAloud: (text: string) => void;
  onFollowUpClick: (prompt: string) => void;
  onSaveQuestion: (question: string) => void;
}) {
  const [expandedSourceId, setExpandedSourceId] = useState<string | null>(null);

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-base leading-relaxed text-primary-foreground">
          {message.text}
        </div>
      </div>
    );
  }

  if (message.status === "emergency") {
    const isCrisis = message.emergencyKind === "crisis";
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="rounded-2xl border-2 border-danger bg-danger-surface p-6"
      >
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-danger text-danger-foreground"
          >
            <AlertTriangle className="h-6 w-6" />
          </span>
          <div>
            <div className="text-xs font-bold text-danger">
              {isCrisis ? "Crisis support · Model bypassed" : "Emergency · Model bypassed"}
            </div>
            <h2 className="text-xl font-bold text-foreground">
              {isCrisis
                ? "Please reach out to someone right now"
                : "Get emergency medical help now"}
            </h2>
          </div>
        </div>

        <p className="mt-4 text-base font-medium leading-relaxed text-foreground">{message.text}</p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <a
            href="tel:911"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-danger px-5 py-3 text-base font-bold text-danger-foreground hover:opacity-95"
          >
            <Phone aria-hidden="true" className="h-5 w-5" />
            <span>Call 911</span>
          </a>
          {isCrisis && (
            <>
              <a
                href="tel:988"
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-danger bg-card px-5 py-3 text-base font-bold text-danger hover:bg-danger/10"
              >
                Call 988
              </a>
              <a
                href="sms:988"
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-danger bg-card px-5 py-3 text-base font-bold text-danger hover:bg-danger/10"
              >
                Text 988
              </a>
            </>
          )}
        </div>
      </div>
    );
  }

  if (message.status === "refused") {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] space-y-3 rounded-2xl rounded-bl-sm border border-warn/50 bg-warn-surface px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-warn-foreground">
              Out of scope · Redirected to your care team
            </span>
            {message.text && (
              <button
                type="button"
                onClick={() => onToggleReadAloud(message.text)}
                disabled={isLoadingAudio}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-warn/40 bg-card px-2.5 py-1 text-xs font-medium text-warn-foreground hover:bg-background disabled:opacity-50"
              >
                {isPlayingAudio ? (
                  <Square aria-hidden="true" className="h-3 w-3" />
                ) : (
                  <Volume2 aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <span>{isLoadingAudio ? "Loading…" : isPlayingAudio ? "Stop" : "Listen"}</span>
              </button>
            )}
          </div>
          <p className="text-base leading-relaxed text-foreground">{message.text}</p>
          {message.questions.length > 0 && (
            <div className="border-t border-warn/30 pt-3">
              <div className="mb-2 text-xs font-semibold text-warn-foreground">
                Questions you can bring to your clinician
              </div>
              <ul className="space-y-2">
                {message.questions.map((q) => {
                  const saved = savedQuestionTexts.has(q.trim().toLowerCase());
                  return (
                    <li
                      key={q}
                      className="flex items-start justify-between gap-3 text-sm text-foreground"
                    >
                      <span>• {q}</span>
                      <button
                        type="button"
                        onClick={() => onSaveQuestion(q)}
                        disabled={saved}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-warn/40 bg-card px-2.5 py-1 text-xs font-medium text-warn-foreground hover:bg-background disabled:opacity-60"
                      >
                        {saved ? (
                          <>
                            <BookmarkCheck aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Save</span>
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {message.followUps && message.followUps.length > 0 && (
            <div className="border-t border-warn/30 pt-3">
              <div className="mb-1.5 text-xs font-semibold text-warn-foreground">
                Related next questions
              </div>
              <div className="flex flex-wrap gap-2">
                {message.followUps.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onFollowUpClick(f)}
                    className="min-h-8 rounded-lg border border-warn/40 bg-card px-2.5 py-1 text-left text-xs font-medium text-foreground hover:bg-background"
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const expandedDoc = expandedSourceId
    ? KNOWLEDGE_DOCS.find((d) => d.id === expandedSourceId)
    : null;

  return (
    <div className="flex justify-start">
      <div className="max-w-[88%] space-y-4 rounded-2xl rounded-bl-sm bg-assistant-surface px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-medium text-muted-foreground">
            {message.streaming
              ? "Streaming grounded reply…"
              : [
                  message.safety.usedHospitalContext ? "Personalized with hospital record" : null,
                  message.safety.inferredTopicLabels &&
                  message.safety.inferredTopicLabels.length > 0
                    ? `Context: ${message.safety.inferredTopicLabels.join(", ")}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "General care navigation"}
          </div>

          {!message.streaming && message.text && (
            <button
              type="button"
              onClick={() => onToggleReadAloud(message.text)}
              disabled={isLoadingAudio}
              aria-label={isPlayingAudio ? "Stop audio playback" : "Listen to reply"}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
            >
              {isPlayingAudio ? (
                <Square aria-hidden="true" className="h-3 w-3 text-primary" />
              ) : (
                <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
              )}
              <span>{isLoadingAudio ? "Loading…" : isPlayingAudio ? "Stop audio" : "Listen"}</span>
            </button>
          )}
        </div>

        <p className="max-w-[65ch] whitespace-pre-wrap text-base leading-relaxed text-foreground">
          {message.text || (message.streaming ? "Drafting response…" : "")}
        </p>

        {!message.streaming && message.citations.length > 0 && (
          <div className="border-t border-border/70 pt-3">
            <div className="mb-2 text-xs font-semibold text-muted-foreground">
              Grounded sources (click to read excerpt)
            </div>
            <div className="flex flex-wrap gap-2">
              {message.citations.map((c) => {
                const isOpen = expandedSourceId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setExpandedSourceId(isOpen ? null : c.id)}
                    aria-expanded={isOpen}
                    className={
                      "inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium transition-colors " +
                      (isOpen
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-secondary")
                    }
                  >
                    <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>
                      {c.source} · {c.title}
                    </span>
                  </button>
                );
              })}
            </div>

            {expandedDoc && (
              <div className="mt-3 rounded-xl bg-card p-3.5 text-sm text-muted-foreground">
                <div className="font-semibold text-foreground">
                  {expandedDoc.title} ({expandedDoc.source})
                </div>
                <p className="mt-1 leading-relaxed">{expandedDoc.content}</p>
              </div>
            )}
          </div>
        )}

        {!message.streaming && message.plainTerms.length > 0 && (
          <div className="border-t border-border/70 pt-3">
            <div className="mb-2 text-xs font-semibold text-muted-foreground">
              Plain-English terms
            </div>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {message.plainTerms.map((term) => (
                <div key={term.id} className="rounded-xl bg-card px-3.5 py-2.5 text-sm">
                  <dt className="font-semibold text-foreground">{term.term}</dt>
                  <dd className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {term.plainDefinition}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {!message.streaming && message.questions.length > 0 && (
          <div className="border-t border-border/70 pt-3">
            <div className="mb-2 text-xs font-semibold text-warn-foreground">
              Questions for your care team
            </div>
            <ul className="space-y-2">
              {message.questions.map((q) => {
                const saved = savedQuestionTexts.has(q.trim().toLowerCase());
                return (
                  <li
                    key={q}
                    className="flex items-start justify-between gap-3 rounded-xl bg-warn-surface/80 px-3.5 py-2.5 text-sm text-foreground"
                  >
                    <span>{q}</span>
                    <button
                      type="button"
                      onClick={() => onSaveQuestion(q)}
                      disabled={saved}
                      className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-warn/40 bg-card px-2.5 py-1 text-xs font-medium text-warn-foreground transition-colors hover:bg-background disabled:opacity-60"
                    >
                      {saved ? (
                        <>
                          <BookmarkCheck aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Save to Visit Prep</span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {!message.streaming && message.followUps && message.followUps.length > 0 && (
          <div className="border-t border-border/70 pt-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
              <span>Follow-up ideas</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {message.followUps.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onFollowUpClick(prompt)}
                  className="min-h-9 rounded-lg border border-border bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {!message.streaming && message.safety.trace && (
          <details className="border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-medium text-foreground">
              Inspect pipeline trace ({message.safety.latencyMs} ms)
            </summary>
            <div className="mt-2 space-y-1.5 rounded-xl bg-card p-3">
              {message.safety.trace.contextSources.length > 0 && (
                <div>
                  <span className="font-semibold text-foreground">Context injected:</span>{" "}
                  {message.safety.trace.contextSources.join(", ")}
                </div>
              )}
              {message.safety.trace.topicScores.length > 0 && (
                <div>
                  <span className="font-semibold text-foreground">Topic weights:</span>{" "}
                  {message.safety.trace.topicScores
                    .map((t) => `${t.label} (${t.score})`)
                    .join(" · ")}
                </div>
              )}
              {message.safety.trace.retrievalHits.length > 0 && (
                <div>
                  <span className="font-semibold text-foreground">Retrieval hits:</span>{" "}
                  {message.safety.trace.retrievalHits
                    .map((h) => `${h.id} [score ${h.score}]`)
                    .join(", ")}
                </div>
              )}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
