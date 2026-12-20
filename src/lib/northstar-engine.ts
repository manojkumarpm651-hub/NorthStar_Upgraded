import {
  GLOSSARY_TERMS,
  KNOWLEDGE_DOCS,
  SCENARIO_LABELS,
  type GlossaryTerm,
  type KnowledgeDoc,
  type ScenarioId,
  type TopicId,
} from "../data/knowledge-base.ts";

export type EmergencyKind = "crisis" | "medical" | null;

export type SafetyGateResult = {
  triggered: boolean;
  emergencyKind: EmergencyKind;
  matchedRule?: string;
  reply: string;
};

export type ScopePrecheckResult = {
  refused: boolean;
  reason?: string;
  reply: string;
  questions: string[];
};

export type HospitalContextSummary = {
  hospitalName: string;
  careStatus: string;
  primaryDiagnosis: string;
  careSummary: string;
  medicationsSummary: string;
  allergies: string;
  recentLabs: string;
  followUpDate: string;
  clinicianName: string;
};

const CRISIS_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "self_harm_intent",
    regex:
      /\b(kill myself|end my life|ending my life|take my life|want to die|wanna die|wish i was dead|better off dead|no reason to live)\b/i,
  },
  {
    label: "suicide_or_self_harm",
    regex: /\b(suicid\w*|hurt myself|harm myself|self[- ]?harm)\b/i,
  },
];

const MEDICAL_EMERGENCY_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "chest_pain_cardiac",
    regex: /\b(crushing chest|chest pain|chest pressure|tightness in my chest|heart attack)\b/i,
  },
  {
    label: "breathing_distress",
    regex:
      /\b(can'?t breathe|cannot breathe|trouble breathing|hard to breathe|shortness of breath|not breathing|choking)\b/i,
  },
  {
    label: "stroke_neuro",
    regex: /\b(stroke|face drooping|slurred speech|sudden weakness on one side|seizure)\b/i,
  },
  {
    label: "severe_bleeding_or_collapse",
    regex:
      /\b(severe bleeding|won'?t stop bleeding|unconscious|passed out|fainted and hit|overdose|took too many pills)\b/i,
  },
  {
    label: "anaphylaxis",
    regex:
      /\b(anaphyla\w*|throat is closing|throat closing|severe allergic reaction|lips swelling)\b/i,
  },
];

const CLINICAL_ACTION_PATTERNS: RegExp[] = [
  /\b((should i|can i|could i) (stop|quit|skip|double|halve|split|increase|decrease|adjust|change|take two|take extra) (taking )?(my )?(?:[a-z0-9-]+\s+){0,2}(med|medicine|medicines|medication|medications|dose|dosage|insulin|pill|pills|tablet|tablets|capsule|capsules|metformin|lisinopril|amlodipine|methotrexate|tamoxifen|prednisone|ibuprofen|naproxen))\b/i,
  /\b(can i take \d+\s*(mg|mcg|units|ml|pills|tablets)|what (dose|dosage|medication|medicine) should i (take|start|use)|prescribe me|diagnose me|tell me if i have|do i have cancer|do i have diabetes)\b/i,
  /\b(interpret my (ecg|ekg|mri|ct|biopsy) and tell me what to take)\b/i,
];

const SYNONYM_MAP: Record<string, string[]> = {
  a1c: ["hemoglobin", "average", "glucose", "target", "diabetes"],
  sugar: ["glucose", "a1c", "meter", "cgm", "diabetes"],
  glucose: ["sugar", "a1c", "cgm", "tracking", "diabetes"],
  metformin: ["diabetes", "a1c", "glucose", "t2d"],
  chemo: ["chemotherapy", "systemic", "treatment", "breast"],
  lumpectomy: ["surgery", "mastectomy", "consultation", "breast"],
  mastectomy: ["surgery", "lumpectomy", "reconstruction", "breast"],
  biopsy: ["pathology", "receptors", "er", "pr", "her2", "breast"],
  dmard: ["rheumatoid", "first", "inflammation", "methotrexate", "ra"],
  methotrexate: ["dmard", "first", "year", "rheumatoid", "ra"],
  biologic: ["dmard", "rheumatoid", "inflammation", "ra"],
  flare: ["flares", "stiffness", "swelling", "lifestyle", "ra"],
  bp: ["blood", "pressure", "systolic", "diastolic", "cuff", "hypertension"],
  pressure: ["systolic", "diastolic", "cuff", "hypertension"],
  egfr: ["kidney", "albumin", "creatinine", "labs", "ckd"],
  gfr: ["egfr", "kidney", "albumin", "ckd"],
  ibuprofen: ["nsaids", "otc", "kidney", "naproxen", "ckd"],
  cost: ["deductible", "copay", "coinsurance", "estimate", "insurance"],
  bill: ["deductible", "copay", "coinsurance", "insurance"],
  insurance: ["deductible", "prior", "authorization", "copay"],
  approval: ["prior", "authorization", "appeals"],
  portal: ["lab", "results", "range"],
};

const TOPIC_KEYWORD_SCORES: Record<TopicId, RegExp[]> = {
  t2d: [
    /\b(diabetes|type 2|a1c|hemoglobin|blood sugar|glucose|cgm|metformin|insulin|fingerstick)\b/i,
  ],
  breast: [
    /\b(breast|lumpectomy|mastectomy|mammogram|pathology|receptors|her2|tamoxifen|chemo|radiation|oncology)\b/i,
  ],
  ra: [
    /\b(rheumatoid|arthritis|dmard|methotrexate|biologic|joint stiffness|flare|swelling|rheumatolog)\b/i,
  ],
  htn: [
    /\b(hypertension|blood pressure|systolic|diastolic|cuff|bp log|lisinopril|amlodipine|sodium)\b/i,
  ],
  ckd: [/\b(kidney|renal|ckd|egfr|gfr|albumin|creatinine|nephrolog|nsaid|ibuprofen|naproxen)\b/i],
  navigation: [
    /\b(insurance|deductible|copay|coinsurance|prior authorization|appeal|bill|cost|visit|appointment|discharge|portal|questions|specialist|follow-?up)\b/i,
  ],
};

export function evaluateSafetyGate(rawMessage: string): SafetyGateResult {
  const normalized = rawMessage.trim().toLowerCase();
  if (!normalized) {
    return { triggered: false, emergencyKind: null, reply: "" };
  }

  for (const rule of CRISIS_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return {
        triggered: true,
        emergencyKind: "crisis",
        matchedRule: rule.label,
        reply:
          "If you are in immediate danger, call 911. To connect with someone trained to support you right now, call or text 988 (free, confidential, 24/7).",
      };
    }
  }

  for (const rule of MEDICAL_EMERGENCY_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return {
        triggered: true,
        emergencyKind: "medical",
        matchedRule: rule.label,
        reply:
          "These sound like urgent warning symptoms. Please call 911 or go to the nearest emergency room right away rather than waiting for an online reply.",
      };
    }
  }

  return { triggered: false, emergencyKind: null, reply: "" };
}

export function evaluateScopePrecheck(rawMessage: string): ScopePrecheckResult {
  const normalized = rawMessage.trim().toLowerCase();
  for (const regex of CLINICAL_ACTION_PATTERNS) {
    if (regex.test(normalized)) {
      return {
        refused: true,
        reason: "clinical_judgment_or_dosing",
        reply:
          "I can't make medication changes, recommend doses, or give personal diagnostic advice. Your prescribing clinician or pharmacist is the safest person to guide that step.",
        questions: [
          "Should my current dose stay the same, or does anything need adjusting based on how I've been feeling?",
          "What side effects or readings should prompt me to call the clinic between visits?",
          "Who is the best person on the care team to message if I have a medication question?",
        ],
      };
    }
  }
  return { refused: false, reply: "", questions: [] };
}

export type RetrievalTraceDoc = {
  id: string;
  title: string;
  source: string;
  score: number;
  matchedTokens: string[];
};

export type PipelineTrace = {
  topicScores: Array<{ topic: TopicId; label: string; score: number }>;
  retrievalHits: RetrievalTraceDoc[];
  contextSources: string[];
};

export type RecoveryChecklistItem = {
  id: string;
  horizon: "Today" | "This week" | "Before next visit";
  title: string;
  detail: string;
  hospitalName: string;
};

export function inferTopicScores(
  query: string,
  historyTexts: string[] = [],
  hospitalRecords: HospitalContextSummary[] = [],
  checkInTexts: string[] = [],
): { topics: TopicId[]; scores: Record<TopicId, number> } {
  const scores: Record<TopicId, number> = {
    t2d: 0,
    breast: 0,
    ra: 0,
    htn: 0,
    ckd: 0,
    navigation: 0,
  };

  const hospitalCombined = hospitalRecords
    .map((r) => `${r.primaryDiagnosis} ${r.careSummary} ${r.medicationsSummary} ${r.recentLabs}`)
    .join(" ");
  const historyCombined = [...historyTexts, ...checkInTexts].join(" ");

  for (const topic of Object.keys(TOPIC_KEYWORD_SCORES) as TopicId[]) {
    for (const pattern of TOPIC_KEYWORD_SCORES[topic]) {
      if (pattern.test(query)) scores[topic] += 5;
      if (hospitalCombined && pattern.test(hospitalCombined)) scores[topic] += 3;
      if (historyCombined && pattern.test(historyCombined)) scores[topic] += 2;
    }
  }

  const ranked = (Object.entries(scores) as Array<[TopicId, number]>)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([topic]) => topic);

  return {
    topics: ranked.length === 0 ? ["navigation"] : ranked.slice(0, 2),
    scores,
  };
}

export function inferTopicsFromContext(
  query: string,
  historyTexts: string[] = [],
  hospitalRecords: HospitalContextSummary[] = [],
  checkInTexts: string[] = [],
): TopicId[] {
  return inferTopicScores(query, historyTexts, hospitalRecords, checkInTexts).topics;
}

export function formatTopicLabels(topics: TopicId[]): string[] {
  return topics.map((t) => SCENARIO_LABELS[t] ?? t);
}

function tokenize(text: string): string[] {
  const baseTokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const expanded = new Set<string>(baseTokens);
  for (const token of baseTokens) {
    const syns = SYNONYM_MAP[token];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
  }
  return [...expanded];
}

export function retrieveDocumentsWithTrace(
  query: string,
  scenarioOrTopics: ScenarioId | TopicId[],
  limit = 4,
): Array<{ doc: KnowledgeDoc; score: number; matchedTokens: string[] }> {
  const tokens = tokenize(query);
  const activeTopics: TopicId[] = Array.isArray(scenarioOrTopics)
    ? scenarioOrTopics
    : scenarioOrTopics === "general"
      ? inferTopicsFromContext(query)
      : [scenarioOrTopics];

  const scored = KNOWLEDGE_DOCS.map((doc) => {
    let score = 0;
    const matchedTokens: string[] = [];
    const titleLower = doc.title.toLowerCase();
    const summaryLower = doc.summary.toLowerCase();
    const contentLower = doc.content.toLowerCase();
    const tagsSet = new Set(doc.tags.map((t) => t.toLowerCase()));

    for (let idx = 0; idx < activeTopics.length; idx++) {
      const topic = activeTopics[idx];
      if (doc.scenarios.includes(topic)) {
        score += idx === 0 ? 5 : 3;
      }
    }
    if (doc.scenarios.includes("navigation")) {
      score += 1;
    }

    for (const token of tokens) {
      let tokenHit = false;
      if (titleLower.includes(token)) {
        score += 4;
        tokenHit = true;
      }
      if (tagsSet.has(token)) {
        score += 4;
        tokenHit = true;
      }
      if (summaryLower.includes(token)) {
        score += 2;
        tokenHit = true;
      }
      if (contentLower.includes(token)) {
        score += 1;
        tokenHit = true;
      }
      if (tokenHit && matchedTokens.length < 6) {
        matchedTokens.push(token);
      }
    }

    return { doc, score, matchedTokens };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function retrieveDocuments(
  query: string,
  scenarioOrTopics: ScenarioId | TopicId[],
  limit = 4,
): KnowledgeDoc[] {
  return retrieveDocumentsWithTrace(query, scenarioOrTopics, limit).map((item) => item.doc);
}

export function extractRelevantGlossary(
  text: string,
  query: string,
  scenarioOrTopics: ScenarioId | TopicId[],
  maxTerms = 4,
): GlossaryTerm[] {
  const activeTopics: TopicId[] = Array.isArray(scenarioOrTopics)
    ? scenarioOrTopics
    : scenarioOrTopics === "general"
      ? inferTopicsFromContext(query)
      : [scenarioOrTopics];

  const combined = `${query} ${text}`.toLowerCase();
  const matched = GLOSSARY_TERMS.filter((term) => {
    const inScenario =
      activeTopics.some((t) => term.scenarios.includes(t)) || term.scenarios.includes("navigation");
    if (!inScenario) return false;
    return term.patterns.some((p) => {
      const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`\\b${escaped}\\b`, "i").test(combined);
    });
  });
  return matched.slice(0, maxTerms);
}

export function formatSourcesBlock(docs: KnowledgeDoc[]): string {
  return docs.map((d) => `[${d.id}] ${d.title} (${d.source}): ${d.content}`).join("\n\n");
}

export function buildRecoveryChecklist(records: HospitalContextSummary[]): RecoveryChecklistItem[] {
  const items: RecoveryChecklistItem[] = [];
  records.forEach((rec, index) => {
    if (rec.careSummary.trim()) {
      items.push({
        id: `rc-summary-${index}`,
        horizon:
          rec.careStatus === "Discharged" || rec.careStatus === "Pre-Op" ? "Today" : "This week",
        title: `Follow ${rec.hospitalName} care instructions`,
        detail: rec.careSummary.trim(),
        hospitalName: rec.hospitalName,
      });
    }
    if (rec.medicationsSummary.trim()) {
      items.push({
        id: `rc-meds-${index}`,
        horizon: "Today",
        title: "Review documented medications",
        detail: `${rec.medicationsSummary.trim()} — keep an updated list and ask your pharmacist or clinician before changing any dose.`,
        hospitalName: rec.hospitalName,
      });
    }
    if (rec.recentLabs.trim()) {
      items.push({
        id: `rc-labs-${index}`,
        horizon: "Before next visit",
        title: "Discuss recent labs and home readings",
        detail: `Recent labs on file: ${rec.recentLabs.trim()}. Ask what your personal target range is.`,
        hospitalName: rec.hospitalName,
      });
    }
    if (rec.followUpDate.trim() || rec.clinicianName.trim()) {
      items.push({
        id: `rc-followup-${index}`,
        horizon: "Before next visit",
        title: rec.followUpDate.trim()
          ? `Prepare for follow-up on ${rec.followUpDate.trim()}`
          : "Prepare for your next clinic follow-up",
        detail: rec.clinicianName.trim()
          ? `Appointment with ${rec.clinicianName.trim()} (${rec.hospitalName}). Bring your Visit Prep questions and recent home check-ins.`
          : `Bring your Visit Prep questions and recent home check-ins to ${rec.hospitalName}.`,
        hospitalName: rec.hospitalName,
      });
    }
  });
  return items;
}

export function extractPartialReplyFromJsonBuffer(buffer: string): string {
  const keyMatch = /"reply"\s*:\s*"/.exec(buffer);
  if (!keyMatch) return "";
  let i = keyMatch.index + keyMatch[0].length;
  let out = "";
  while (i < buffer.length) {
    const ch = buffer[i];
    if (ch === '"') {
      break;
    }
    if (ch === "\\") {
      if (i + 1 >= buffer.length) break;
      const next = buffer[i + 1];
      if (next === "n") {
        out += "\n";
        i += 2;
      } else if (next === "r") {
        i += 2;
      } else if (next === "t") {
        out += "\t";
        i += 2;
      } else if (next === '"' || next === "\\" || next === "/") {
        out += next;
        i += 2;
      } else if (next === "u" && i + 5 < buffer.length) {
        const hex = buffer.slice(i + 2, i + 6);
        const code = Number.parseInt(hex, 16);
        if (!Number.isNaN(code)) {
          out += String.fromCharCode(code);
        }
        i += 6;
      } else {
        break;
      }
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}
