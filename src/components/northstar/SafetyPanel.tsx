import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { SCENARIO_LABELS } from "../../data/knowledge-base";
import { type SessionRecord } from "../../lib/firestore-service";
import { type LocalCareMemory, type SafetyState } from "./types";

type SafetyPanelProps = {
  safety: SafetyState | null;
  loading: boolean;
  isSignedIn: boolean;
  sessions: SessionRecord[];
  activeSessionId: string;
  onSelectSession: (session: SessionRecord) => void;
  onDeleteSession: (sessionId: string) => void;
  careMemories: LocalCareMemory[];
  onAddMemory: (label: string, detail: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
};

type RailTab = "trace" | "memory" | "history";

export function SafetyPanel({
  safety,
  loading,
  isSignedIn,
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  careMemories,
  onAddMemory,
  onDeleteMemory,
}: SafetyPanelProps) {
  const [railTab, setRailTab] = useState<RailTab>("trace");
  const [memLabel, setMemLabel] = useState("");
  const [memDetail, setMemDetail] = useState("");
  const [savingMem, setSavingMem] = useState(false);

  async function handleSaveMemory(e: FormEvent) {
    e.preventDefault();
    if (!memLabel.trim() || !memDetail.trim() || savingMem) return;
    setSavingMem(true);
    try {
      await onAddMemory(memLabel.trim(), memDetail.trim());
      setMemLabel("");
      setMemDetail("");
    } finally {
      setSavingMem(false);
    }
  }

  return (
    <aside
      aria-label="Safety trace, care memory, and saved conversations"
      className="space-y-4 lg:sticky lg:top-6 lg:h-fit"
    >
      <section className="rounded-2xl border border-border bg-card p-5">
        <div
          role="tablist"
          aria-label="Companion rail sections"
          className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1"
        >
          {(
            [
              { id: "trace", label: "Trace" },
              {
                id: "memory",
                label: careMemories.length > 0 ? `Memory (${careMemories.length})` : "Memory",
              },
              {
                id: "history",
                label: isSignedIn && sessions.length > 0 ? `Chats (${sessions.length})` : "Chats",
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={railTab === tab.id}
              onClick={() => setRailTab(tab.id)}
              className={
                "min-h-9 rounded-lg px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors " +
                (railTab === tab.id
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        {railTab === "trace" && (
          <div>
            <div className="mb-4">
              <h2 className="text-base font-semibold text-foreground">
                Safety &amp; pipeline trace
              </h2>
              <p className="text-sm text-muted-foreground">
                {loading
                  ? "Streaming reply and checking safety rails…"
                  : "How the latest reply was grounded"}
              </p>
            </div>

            {!safety ? (
              <p className="text-sm text-muted-foreground">
                Send a message to inspect the 911/988 gate, topic weights, retrieval match scores,
                context sources, citations, and latency.
              </p>
            ) : (
              <dl className="divide-y divide-border/70 text-sm">
                <div className="py-3 first:pt-0">
                  <dt className="text-xs font-semibold text-muted-foreground">Emergency gate</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {safety.emergency ? (
                      <span className="text-danger">
                        Triggered (
                        {safety.emergencyKind === "crisis" ? "Crisis · 988" : "Medical · 911"})
                        {safety.modelBypassed ? " · Model bypassed" : ""}
                      </span>
                    ) : (
                      <span>Clear · Passed to retrieval</span>
                    )}
                  </dd>
                </div>

                <div className="py-3">
                  <dt className="text-xs font-semibold text-muted-foreground">Scope decision</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {safety.inScope ? (
                      <span>In scope · Information &amp; navigation</span>
                    ) : (
                      <span className="text-warn-foreground">
                        Redirected → {safety.redirectedTo ?? "Your care team"}
                        {safety.modelBypassed ? " · Deterministic gate" : ""}
                      </span>
                    )}
                  </dd>
                </div>

                <div className="py-3">
                  <dt className="text-xs font-semibold text-muted-foreground">
                    Auto-detected context &amp; weights
                  </dt>
                  <dd className="mt-1 text-xs font-medium text-foreground">
                    {safety.trace && safety.trace.topicScores.length > 0 ? (
                      <ul className="space-y-1">
                        {safety.trace.topicScores.slice(0, 3).map((t) => (
                          <li key={t.topic} className="flex items-center justify-between gap-2">
                            <span>{t.label}</span>
                            <span className="font-mono tabular-nums text-muted-foreground">
                              score {t.score}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : safety.inferredTopicLabels && safety.inferredTopicLabels.length > 0 ? (
                      safety.inferredTopicLabels.join(", ")
                    ) : (
                      "General care"
                    )}
                  </dd>
                </div>

                <div className="py-3">
                  <dt className="text-xs font-semibold text-muted-foreground">
                    Active personalization sources
                  </dt>
                  <dd className="mt-1 text-xs text-foreground">
                    {safety.trace && safety.trace.contextSources.length > 0
                      ? safety.trace.contextSources.join(" · ")
                      : safety.usedHospitalContext
                        ? "Hospital care record on file"
                        : "General knowledge only"}
                  </dd>
                </div>

                <div className="py-3">
                  <dt className="text-xs font-semibold text-muted-foreground">
                    Retrieved hits ({safety.retrieved.length})
                  </dt>
                  <dd className="mt-1.5">
                    {safety.trace && safety.trace.retrievalHits.length > 0 ? (
                      <ul className="space-y-1.5 text-foreground">
                        {safety.trace.retrievalHits.map((hit) => (
                          <li key={hit.id} className="text-xs">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate font-medium">
                                {hit.source} · {hit.title}
                              </span>
                              <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                                {hit.score}
                              </span>
                            </div>
                            {hit.matchedTokens.length > 0 && (
                              <div className="truncate text-[11px] text-muted-foreground">
                                matched: {hit.matchedTokens.join(", ")}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : safety.retrieved.length === 0 ? (
                      <span className="text-muted-foreground">None</span>
                    ) : (
                      <ul className="space-y-1 text-foreground">
                        {safety.retrieved.map((doc) => (
                          <li key={doc.id} className="truncate text-xs">
                            <span className="font-medium">{doc.source}</span> · {doc.title}
                          </li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>

                <div className="py-3">
                  <dt className="text-xs font-semibold text-muted-foreground">
                    Citations used ({safety.citations.length})
                  </dt>
                  <dd className="mt-1.5">
                    {safety.citations.length === 0 ? (
                      <span className="text-muted-foreground">None</span>
                    ) : (
                      <ul className="space-y-1 text-primary">
                        {safety.citations.map((doc) => (
                          <li key={doc.id} className="truncate text-xs font-medium">
                            {doc.source} · {doc.title}
                          </li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>

                <div className="pt-3">
                  <dt className="text-xs font-semibold text-muted-foreground">Latency</dt>
                  <dd className="mt-1 font-mono text-xs tabular-nums text-foreground">
                    {safety.latencyMs} ms
                  </dd>
                </div>
              </dl>
            )}
          </div>
        )}

        {railTab === "memory" && (
          <div>
            <div className="mb-3">
              <h2 className="text-base font-semibold text-foreground">Persistent care memory</h2>
              <p className="text-xs text-muted-foreground">
                Save preferences or practical notes (like your pharmacy or preferred contact time)
                so Northstar remembers them across chats.
              </p>
            </div>

            <form onSubmit={handleSaveMemory} className="space-y-2.5 border-b border-border pb-4">
              <div>
                <label htmlFor="mem-label" className="block text-xs font-semibold text-foreground">
                  Short label
                </label>
                <input
                  id="mem-label"
                  type="text"
                  maxLength={80}
                  value={memLabel}
                  onChange={(e) => setMemLabel(e.target.value)}
                  placeholder="Preferred pharmacy"
                  className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-ring"
                />
              </div>
              <div>
                <label htmlFor="mem-detail" className="block text-xs font-semibold text-foreground">
                  Note for Northstar
                </label>
                <textarea
                  id="mem-detail"
                  rows={2}
                  maxLength={280}
                  value={memDetail}
                  onChange={(e) => setMemDetail(e.target.value)}
                  placeholder="Harbor Pharmacy on 4th Ave; prefer morning lab slots"
                  className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-ring"
                />
              </div>
              <button
                type="submit"
                disabled={!memLabel.trim() || !memDetail.trim() || savingMem}
                className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{savingMem ? "Saving…" : "Save care note"}</span>
              </button>
            </form>

            <div className="mt-3">
              {careMemories.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No care memory notes saved yet. Add one above to tailor future replies.
                </p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {careMemories.map((m) => (
                    <li key={m.id} className="flex items-start justify-between gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-foreground">{m.label}</div>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {m.detail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteMemory(m.id)}
                        aria-label={`Remove care note ${m.label}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-danger"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {railTab === "history" && (
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">Saved conversations</h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {isSignedIn ? `${sessions.length} synced` : "Guest mode"}
              </span>
            </div>

            {!isSignedIn ? (
              <p className="text-sm text-muted-foreground">
                Sign in with Google above to save conversations and resume previous threads in
                Firebase.
              </p>
            ) : sessions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Your saved conversations will appear here as soon as you send a message.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {sessions.slice(0, 8).map((s) => {
                  const isCurrent = s.id === activeSessionId;
                  const scenarioLabel = SCENARIO_LABELS[s.scenarioId] ?? s.scenarioId;
                  return (
                    <li key={s.id} className="flex items-center justify-between gap-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectSession(s)}
                        className={
                          "min-w-0 flex-1 text-left transition-colors " +
                          (isCurrent ? "text-primary" : "text-foreground hover:text-primary")
                        }
                      >
                        <div className="truncate text-sm font-medium">{s.title}</div>
                        <div className="truncate text-xs text-muted-foreground tabular-nums">
                          {scenarioLabel} · {s.messageCount} msgs
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(s.id)}
                        aria-label={`Delete conversation ${s.title}`}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-danger"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>
    </aside>
  );
}
