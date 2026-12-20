import { type ScenarioId, type TopicId } from "../../data/knowledge-base";
import { type HomeCheckInFeeling, type HomeCheckInMetric } from "../../lib/firestore-service";
import { type PipelineTrace } from "../../lib/northstar-engine";
import { type CitationItem } from "../../server/chat";

export type NavTab = "companion" | "visit-prep" | "library" | "hospital" | "admin";

export type PlainTermItem = {
  id: string;
  term: string;
  plainDefinition: string;
};

export type SafetyState = {
  emergency: boolean;
  emergencyKind: "none" | "medical" | "crisis";
  retrieved: CitationItem[];
  citations: CitationItem[];
  inScope: boolean;
  redirectedTo?: string;
  inferredTopics?: TopicId[];
  inferredTopicLabels?: string[];
  usedHospitalContext?: boolean;
  trace?: PipelineTrace;
  modelBypassed: boolean;
  latencyMs: number;
};

export type UiMessage =
  | {
      id: string;
      role: "user";
      text: string;
    }
  | {
      id: string;
      role: "assistant";
      status: "ok" | "refused" | "emergency";
      emergencyKind: "none" | "medical" | "crisis";
      text: string;
      streaming?: boolean;
      citations: CitationItem[];
      retrieved: CitationItem[];
      questions: string[];
      followUps?: string[];
      plainTerms: PlainTermItem[];
      safety: SafetyState;
    };

export type LocalVisitQuestion = {
  id: string;
  scenarioId: ScenarioId;
  text: string;
  sourceTitle: string;
  checked: boolean;
  createdAtMs: number;
};

export type LocalCheckIn = {
  id: string;
  metricType: HomeCheckInMetric;
  value: string;
  feeling: HomeCheckInFeeling;
  note: string;
  createdAtMs: number;
};

export type LocalCareMemory = {
  id: string;
  label: string;
  detail: string;
  createdAtMs: number;
};
