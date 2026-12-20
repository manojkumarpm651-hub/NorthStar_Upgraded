import { ArrowRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import {
  GLOSSARY_TERMS,
  KNOWLEDGE_DOCS,
  SCENARIOS,
  type ScenarioId,
  type TopicId,
} from "../../data/knowledge-base";

type KnowledgeLibraryViewProps = {
  onAskAboutTopic: (scenarioId: ScenarioId, prompt: string) => void;
};

export function KnowledgeLibraryView({ onAskAboutTopic }: KnowledgeLibraryViewProps) {
  const [search, setSearch] = useState("");
  const [selectedScenario, setSelectedScenario] = useState<TopicId | "all">("all");

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return KNOWLEDGE_DOCS.filter((doc) => {
      const matchesScenario =
        selectedScenario === "all" || doc.scenarios.includes(selectedScenario);
      if (!matchesScenario) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q) ||
        doc.content.toLowerCase().includes(q) ||
        doc.source.toLowerCase().includes(q) ||
        doc.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [search, selectedScenario]);

  const filteredTerms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((term) => {
      const matchesScenario =
        selectedScenario === "all" || term.scenarios.includes(selectedScenario);
      if (!matchesScenario) return false;
      if (!q) return true;
      return term.term.toLowerCase().includes(q) || term.plainDefinition.toLowerCase().includes(q);
    });
  }, [search, selectedScenario]);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Vetted knowledge library
          </h1>
          <p className="mt-1 text-base text-muted-foreground">
            Plain-language reference guides and glossary terms used to ground Northstar replies.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search knowledge library"
            placeholder="Search A1C, surgery, eGFR, costs…"
            className="min-h-11 w-full rounded-xl border border-input bg-card pl-10 pr-4 text-sm text-foreground outline-none focus:border-ring"
          />
        </div>
      </div>

      <div role="group" aria-label="Filter library by topic" className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedScenario("all")}
          className={
            "min-h-10 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors " +
            (selectedScenario === "all"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-secondary")
          }
        >
          All topics ({KNOWLEDGE_DOCS.length})
        </button>
        {SCENARIOS.map((s) => {
          const active = selectedScenario === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedScenario(s.id)}
              className={
                "min-h-10 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors " +
                (active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-secondary")
              }
            >
              {s.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="Reference guides" className="space-y-4">
          <h2 className="text-base font-semibold text-foreground tabular-nums">
            Reference guides ({filteredDocs.length})
          </h2>

          {filteredDocs.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <p className="text-base font-medium text-foreground">No matching guides</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try clearing your search filter or picking another topic above.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border rounded-2xl border border-border bg-card">
              {filteredDocs.map((doc) => {
                const primaryScenario = doc.scenarios[0] ?? "navigation";
                const scenarioLabels = doc.scenarios
                  .map((id) => SCENARIOS.find((s) => s.id === id)?.label ?? id)
                  .slice(0, 2)
                  .join(" · ");
                return (
                  <article key={doc.id} className="p-5">
                    <div className="text-xs font-medium text-muted-foreground">
                      {doc.source} · {scenarioLabels}
                    </div>
                    <h3 className="mt-1 text-lg font-semibold text-foreground">{doc.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {doc.content}
                    </p>
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() =>
                          onAskAboutTopic(
                            primaryScenario,
                            `Can you explain ${doc.title.toLowerCase()} in simple terms?`,
                          )
                        }
                        className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                      >
                        <span>Ask Northstar about this</span>
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside aria-label="Plain-English glossary" className="space-y-4">
          <h2 className="text-base font-semibold text-foreground tabular-nums">
            Plain-English glossary ({filteredTerms.length})
          </h2>
          <div className="divide-y divide-border rounded-2xl border border-border bg-card px-5">
            {filteredTerms.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">No matching glossary terms.</p>
            ) : (
              filteredTerms.map((term) => (
                <div key={term.id} className="py-4">
                  <div className="text-sm font-semibold text-foreground">{term.term}</div>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {term.plainDefinition}
                  </p>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
