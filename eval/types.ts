import type { OllamaChatMessage } from "../src/types";

// ── Ablation Configuration ─────────────────────────────────

export type AblationConfigName =
  | "baseline"
  | "vectors_only"
  | "shards_only"
  | "vectors_shards"
  | "full";

export interface EvalConfig {
  name: AblationConfigName;
  vectors: boolean;
  shards: boolean;
  personas: boolean;
  model: string;
}

export const ABLATION_CONFIGS: Omit<EvalConfig, "model">[] = [
  { name: "baseline", vectors: false, shards: false, personas: false },
  { name: "vectors_only", vectors: true, shards: false, personas: false },
  { name: "shards_only", vectors: false, shards: true, personas: false },
  { name: "vectors_shards", vectors: true, shards: true, personas: false },
  { name: "full", vectors: true, shards: true, personas: true },
];

// ── Scenario Definition ────────────────────────────────────

export interface ScenarioTurn {
  role: "user";
  content: string;
  annotations?: {
    introduces?: string[];
    probes?: string[];
    recall_test?: string[];
  };
}

export interface EntityGroundTruth {
  type: string;
  attributes: Record<string, string>;
}

export interface TemporalAssertion {
  after: number;
  before: number;
  claim: string;
}

export interface MemoryReference {
  turn: number;
  should_recall: number[];
}

export interface GroundTruth {
  entities: Record<string, EntityGroundTruth>;
  temporal_assertions?: TemporalAssertion[];
  memory_references?: MemoryReference[];
}

export type EvalDimension = "EC" | "PF" | "TC" | "MRQ" | "NQ" | "CED";

export interface Scenario {
  id: string;
  name: string;
  description: string;
  version: number;
  target_dimensions: EvalDimension[];
  ground_truth: GroundTruth;
  turns: ScenarioTurn[];
}

// ── Turn Logging ───────────────────────────────────────────

export interface RetrievedMemory {
  turnIndex: number;
  content: string;
  similarity: number;
}

export interface TurnLog {
  turnIndex: number;
  userContent: string;
  assistantContent: string;
  annotations?: ScenarioTurn["annotations"];
  messages: OllamaChatMessage[];
  shardSnapshot: Record<string, unknown> | null;
  retrievedMemories: RetrievedMemory[] | null;
  activePersona: Record<string, unknown> | null;
}

// ── Contradiction Detection ────────────────────────────────

export type ContradictionCategory =
  | "characterization"
  | "factual_detail"
  | "timeline_plot"
  | "world_building"
  | "narrative_style";

export type Severity = "low" | "medium" | "high";

export interface Contradiction {
  type: ContradictionCategory;
  subtype: string;
  turn_a: number;
  turn_b: number;
  evidence_a: string;
  evidence_b: string;
  severity: Severity;
  confidence: number;
}

// ── NLI Result ─────────────────────────────────────────────

export type NLILabel = "entailment" | "contradiction" | "neutral";

export interface NLIResult {
  label: NLILabel;
  score: number;
}

// ── Metrics ────────────────────────────────────────────────

export interface RetrievalMetrics {
  precision_at_5: number;
  recall_at_5: number;
  mrr: number;
}

export interface EvalMetrics {
  entity_consistency: number;
  persona_fidelity: number;
  temporal_coherence: number;
  memory_retrieval_quality: RetrievalMetrics;
  narrative_quality: number;
  contradiction_error_density: number;
  gptism_rate: number;
}

// ── Reports ────────────────────────────────────────────────

export interface EvalReport {
  session_id: string;
  scenario: string;
  timestamp: string;
  config: EvalConfig;
  turn_count: number;
  metrics: EvalMetrics;
  contradictions: Contradiction[];
  turn_logs: TurnLog[];
}

export interface AblationReport {
  scenario: string;
  timestamp: string;
  repetitions: number;
  configs: Record<AblationConfigName, EvalMetrics>;
}
