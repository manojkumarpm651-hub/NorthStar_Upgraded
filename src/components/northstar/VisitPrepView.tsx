import { Activity, CalendarClock, Check, Copy, Plus, Printer, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { SCENARIOS, SCENARIO_LABELS, type ScenarioId } from "../../data/knowledge-base";
import {
  type HomeCheckInFeeling,
  type HomeCheckInMetric,
  type HospitalPatientRecord,
} from "../../lib/firestore-service";
import { buildRecoveryChecklist, type HospitalContextSummary } from "../../lib/northstar-engine";
import { type LocalCheckIn, type LocalVisitQuestion } from "./types";

type VisitPrepViewProps = {
  questions: LocalVisitQuestion[];
  activeScenarioId: ScenarioId;
  isSignedIn: boolean;
  onAddQuestion: (text: string, scenarioId: ScenarioId, sourceTitle: string) => Promise<void>;
  onToggleQuestion: (id: string, checked: boolean) => Promise<void>;
  onDeleteQuestion: (id: string) => Promise<void>;
  hospitalRecords: HospitalPatientRecord[];
  checkIns: LocalCheckIn[];
  onAddCheckIn: (params: {
    metricType: HomeCheckInMetric;
    value: string;
    feeling: HomeCheckInFeeling;
    note: string;
  }) => Promise<void>;
  onDeleteCheckIn: (id: string) => Promise<void>;
};

type CarePlanSubTab = "checklist" | "timeline" | "check-ins";

const METRICS: HomeCheckInMetric[] = [
  "Blood Pressure",
  "Blood Sugar",
  "Symptom / Pain",
  "Medication Note",
];

const FEELINGS: HomeCheckInFeeling[] = ["Good", "Okay", "Flag for Doctor"];

export function VisitPrepView({
  questions,
  activeScenarioId,
  isSignedIn,
  onAddQuestion,
  onToggleQuestion,
  onDeleteQuestion,
  hospitalRecords,
  checkIns,
  onAddCheckIn,
  onDeleteCheckIn,
}: VisitPrepViewProps) {
  const [subTab, setSubTab] = useState<CarePlanSubTab>("checklist");

  // Visit checklist state
  const [newText, setNewText] = useState("");
  const [newScenario, setNewScenario] = useState<ScenarioId>(activeScenarioId);
  const [filter, setFilter] = useState<"all" | "pending" | "done">("all");
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Home check-in form state
  const [metricType, setMetricType] = useState<HomeCheckInMetric>("Blood Pressure");
  const [checkValue, setCheckValue] = useState("");
  const [feeling, setFeeling] = useState<HomeCheckInFeeling>("Good");
  const [checkNote, setCheckNote] = useState("");
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const filtered = questions.filter((q) => {
    if (filter === "pending") return !q.checked;
    if (filter === "done") return q.checked;
    return true;
  });

  const pendingCount = questions.filter((q) => !q.checked).length;
  const flaggedCheckIns = checkIns.filter((c) => c.feeling === "Flag for Doctor").length;

  const recoveryItems = useMemo(() => {
    const summaries: HospitalContextSummary[] = hospitalRecords.map((r) => ({
      hospitalName: r.hospitalName,
      careStatus: r.careStatus,
      primaryDiagnosis: r.primaryDiagnosis,
      careSummary: r.careSummary,
      medicationsSummary: r.medicationsSummary,
      allergies: r.allergies,
      recentLabs: r.recentLabs,
      followUpDate: r.followUpDate,
      clinicianName: r.clinicianName,
    }));
    return buildRecoveryChecklist(summaries);
  }, [hospitalRecords]);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = newText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAddQuestion(trimmed, newScenario, "Added by you");
      setNewText("");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddCheckInSubmit(e: FormEvent) {
    e.preventDefault();
    const val = checkValue.trim();
    if (!val || savingCheckIn) return;
    setSavingCheckIn(true);
    try {
      await onAddCheckIn({
        metricType,
        value: val,
        feeling,
        note: checkNote.trim(),
      });
      setCheckValue("");
      setCheckNote("");
      setFeeling("Good");
    } finally {
      setSavingCheckIn(false);
    }
  }

  async function copyAgenda() {
    if (questions.length === 0 && checkIns.length === 0) return;
    const parts: string[] = [];
    if (questions.length > 0) {
      const lines = questions.map((q, idx) => {
        const scenarioLabel = SCENARIO_LABELS[q.scenarioId] ?? q.scenarioId;
        const mark = q.checked ? "[x]" : "[ ]";
        return `${idx + 1}. ${mark} ${q.text} (${scenarioLabel})`;
      });
      parts.push(`Questions for my care team\n${lines.join("\n")}`);
    }
    if (checkIns.length > 0) {
      const cLines = checkIns
        .slice(0, 8)
        .map(
          (c) =>
            `- ${c.metricType}: ${c.value} (${c.feeling})${c.note ? ` — ${c.note}` : ""} · ${new Date(c.createdAtMs).toLocaleDateString()}`,
        );
      parts.push(`Recent home check-ins\n${cLines.join("\n")}`);
    }
    await navigator.clipboard.writeText(parts.join("\n\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            My care plan &amp; visit prep
          </h1>
          <p className="mt-1 text-base text-muted-foreground">
            Organize visit questions, review your hospital recovery timeline, and log home readings
            for your next appointment.
          </p>
        </div>

        <div className="no-print flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void copyAgenda()}
            disabled={questions.length === 0 && checkIns.length === 0}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-40"
          >
            {copied ? (
              <Check aria-hidden="true" className="h-4 w-4 text-primary" />
            ) : (
              <Copy aria-hidden="true" className="h-4 w-4" />
            )}
            <span>{copied ? "Copied sheet" : "Copy sheet"}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={questions.length === 0 && checkIns.length === 0 && recoveryItems.length === 0}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Printer aria-hidden="true" className="h-4 w-4" />
            <span>Print sheet</span>
          </button>
        </div>
      </div>

      {/* Segmented Switcher */}
      <div
        role="tablist"
        aria-label="Care plan and visit prep sections"
        className="no-print inline-flex flex-wrap items-center gap-1 rounded-xl bg-secondary p-1"
      >
        {(
          [
            {
              id: "checklist",
              label: pendingCount > 0 ? `Visit checklist (${pendingCount})` : "Visit checklist",
            },
            {
              id: "timeline",
              label:
                recoveryItems.length > 0
                  ? `Recovery timeline (${recoveryItems.length})`
                  : "Recovery timeline",
            },
            {
              id: "check-ins",
              label: checkIns.length > 0 ? `Home check-ins (${checkIns.length})` : "Home check-ins",
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            onClick={() => setSubTab(tab.id)}
            className={
              "min-h-10 rounded-lg px-4 py-1.5 text-sm font-medium whitespace-nowrap transition-colors " +
              (subTab === tab.id
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground")
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!isSignedIn && (
        <div className="no-print rounded-2xl border border-warn/40 bg-warn-surface px-5 py-3.5 text-sm text-warn-foreground">
          You are using guest mode — your checklist and check-ins stay in this browser tab. Sign in
          with Google in the top bar to save and sync with Firebase.
        </div>
      )}

      {/* SUB-TAB 1: VISIT CHECKLIST */}
      {subTab === "checklist" && (
        <div className="space-y-6">
          <form
            onSubmit={handleAdd}
            className="no-print rounded-2xl border border-border bg-card p-5"
          >
            <label
              htmlFor="custom-question"
              className="block text-sm font-semibold text-foreground"
            >
              Add a question for your care team
            </label>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                id="custom-question"
                type="text"
                maxLength={400}
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                placeholder="Example: What target range makes sense for me this month?"
                className="min-h-11 flex-1 rounded-xl border border-input bg-background px-4 py-2 text-base text-foreground outline-none focus:border-ring"
              />
              <select
                aria-label="Topic for question"
                value={newScenario}
                onChange={(e) => setNewScenario(e.target.value as ScenarioId)}
                className="min-h-11 rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-ring"
              >
                <option value="general">General care</option>
                {SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!newText.trim() || submitting}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div className="text-sm text-muted-foreground tabular-nums">
                {pendingCount} to ask · {questions.length} total
              </div>
              <div
                role="group"
                aria-label="Filter questions"
                className="flex items-center gap-1 rounded-xl bg-secondary p-1"
              >
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "pending", label: "To ask" },
                    { id: "done", label: "Discussed" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={
                      "min-h-9 rounded-lg px-3 py-1 text-sm font-medium transition-colors " +
                      (filter === opt.id
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground")
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-base font-medium text-foreground">No questions here yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Save suggested questions from any Companion reply or add your own above.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {filtered.map((item) => {
                  const scenarioLabel = SCENARIO_LABELS[item.scenarioId] ?? item.scenarioId;
                  return (
                    <li key={item.id} className="flex items-start gap-3 py-4">
                      <input
                        id={`vq-${item.id}`}
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => void onToggleQuestion(item.id, e.target.checked)}
                        className="mt-1 h-5 w-5 shrink-0 rounded border-input accent-primary"
                      />
                      <label htmlFor={`vq-${item.id}`} className="min-w-0 flex-1 cursor-pointer">
                        <div
                          className={
                            "text-base leading-relaxed " +
                            (item.checked
                              ? "text-muted-foreground line-through"
                              : "font-medium text-foreground")
                          }
                        >
                          {item.text}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {scenarioLabel} · {item.sourceTitle}
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => void onDeleteQuestion(item.id)}
                        aria-label={`Remove question: ${item.text}`}
                        className="no-print inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-danger"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: AUTO RECOVERY TIMELINE */}
      {subTab === "timeline" && (
        <section className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-start gap-3 border-b border-border pb-4">
            <CalendarClock aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Structured recovery &amp; follow-up timeline
              </h2>
              <p className="text-sm text-muted-foreground">
                Automatically organized from hospital discharge instructions, labs, and follow-up
                schedules linked to your email.
              </p>
            </div>
          </div>

          {recoveryItems.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-base font-medium text-foreground">
                No hospital records linked yet
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {isSignedIn
                  ? "When your hospital care coordinator uploads your discharge plan for your signed-in email, your Today / This week / Before next visit checklist appears here automatically."
                  : "Sign in with the Google email registered at your hospital to load your care timeline automatically."}
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              {(["Today", "This week", "Before next visit"] as const).map((horizon) => {
                const group = recoveryItems.filter((item) => item.horizon === horizon);
                if (group.length === 0) return null;
                return (
                  <div key={horizon}>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {horizon}
                    </h3>
                    <ul className="mt-2 divide-y divide-border/70">
                      {group.map((item) => (
                        <li key={item.id} className="py-3.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-base font-medium text-foreground">
                              {item.title}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {item.hospitalName}
                            </span>
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            {item.detail}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 3: PATIENT HOME HEALTH CHECK-INS */}
      {subTab === "check-ins" && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddCheckInSubmit}
            className="no-print rounded-2xl border border-border bg-card p-5"
          >
            <div className="flex items-start gap-2.5 border-b border-border pb-3">
              <Activity aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <h2 className="text-base font-semibold text-foreground">Log a home check-in</h2>
                <p className="text-xs text-muted-foreground">
                  Recent readings are automatically shared with Northstar to help you prepare visit
                  questions.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ci-metric" className="block text-xs font-semibold text-foreground">
                  Check-in type
                </label>
                <select
                  id="ci-metric"
                  value={metricType}
                  onChange={(e) => setMetricType(e.target.value as HomeCheckInMetric)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-ring"
                >
                  {METRICS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ci-value" className="block text-xs font-semibold text-foreground">
                  Reading or observation
                </label>
                <input
                  id="ci-value"
                  type="text"
                  required
                  maxLength={120}
                  value={checkValue}
                  onChange={(e) => setCheckValue(e.target.value)}
                  placeholder="e.g. 128/78 mmHg or 118 mg/dL fasting"
                  className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-ring"
                />
              </div>
            </div>

            <div className="mt-3">
              <span className="block text-xs font-semibold text-foreground">
                How does this feel?
              </span>
              <div
                role="group"
                aria-label="Check-in status"
                className="mt-1.5 flex flex-wrap gap-2"
              >
                {FEELINGS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFeeling(opt)}
                    className={
                      "min-h-10 rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-colors " +
                      (feeling === opt
                        ? opt === "Flag for Doctor"
                          ? "border-warn bg-warn-surface text-warn-foreground"
                          : "border-primary bg-accent text-accent-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground")
                    }
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                aria-label="Optional context note"
                maxLength={400}
                value={checkNote}
                onChange={(e) => setCheckNote(e.target.value)}
                placeholder="Optional note (e.g., before breakfast, mild ankle swelling)"
                className="min-h-11 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-ring"
              />
              <button
                type="submit"
                disabled={!checkValue.trim() || savingCheckIn}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                <span>{savingCheckIn ? "Saving…" : "Save check-in"}</span>
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h2 className="text-base font-semibold text-foreground">Home check-in log</h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {checkIns.length} entries
                {flaggedCheckIns > 0 ? ` · ${flaggedCheckIns} flagged for doctor` : ""}
              </span>
            </div>

            {checkIns.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No home check-ins logged yet. Record blood pressure, blood sugar, symptoms, or
                medication notes above.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {checkIns.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-xs font-semibold text-muted-foreground">
                          {item.metricType}
                        </span>
                        <span className="font-mono text-base font-semibold tabular-nums text-foreground">
                          {item.value}
                        </span>
                        <span
                          className={
                            "text-xs font-semibold " +
                            (item.feeling === "Flag for Doctor"
                              ? "text-warn-foreground"
                              : item.feeling === "Good"
                                ? "text-primary"
                                : "text-muted-foreground")
                          }
                        >
                          · {item.feeling}
                        </span>
                      </div>
                      {item.note && (
                        <p className="mt-1 text-sm text-muted-foreground">{item.note}</p>
                      )}
                      <div className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
                        {new Date(item.createdAtMs).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteCheckIn(item.id)}
                      aria-label={`Delete ${item.metricType} entry`}
                      className="no-print inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-danger"
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
