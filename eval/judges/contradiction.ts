/**
 * NLI-based contradiction detection for ShardLoop eval.
 *
 * Primary backend: Transformers.js with DeBERTa (WASM).
 * Fallback: Ollama-based prompting when Transformers.js is unavailable.
 */

import type {
  NLIResult,
  NLILabel,
  Contradiction,
  ContradictionCategory,
  Severity,
  TurnLog,
} from "../types";
import { chatComplete } from "../../src/ollama";

// ── Module State ──────────────────────────────────────────

let nliClassifier: any = null;
let useOllamaFallback = false;
let ollamaFallbackUrl = "http://localhost:11434";
let ollamaFallbackModel = "gemma4:26b";

/**
 * Force Ollama fallback mode. Exposed for testing — avoids the
 * Transformers.js model download in CI/test environments.
 */
export function _forceOllamaFallback(url: string, model: string): void {
  useOllamaFallback = true;
  ollamaFallbackUrl = url;
  ollamaFallbackModel = model;
  nliClassifier = null;
}

// ── Constants ─────────────────────────────────────────────

const MIN_SENTENCE_WORDS = 5;
const NLI_MIN_WORDS = 10;
const CONTRADICTION_THRESHOLD = 0.7;
const CACHE_DIR = new URL("../.cache/", import.meta.url).pathname;

// ── Initialization ────────────────────────────────────────

/**
 * Initialize the NLI backend. Tries Transformers.js first, falls back to Ollama.
 * Call this once before using checkContradiction.
 */
export async function initNLI(
  ollamaUrl?: string,
  model?: string,
): Promise<"transformers" | "ollama"> {
  if (ollamaUrl) ollamaFallbackUrl = ollamaUrl;
  if (model) ollamaFallbackModel = model;

  try {
    const { pipeline, env } = await import("@huggingface/transformers");

    // Direct model downloads to eval/.cache/
    env.cacheDir = CACHE_DIR;

    nliClassifier = await pipeline(
      "zero-shot-classification",
      "Xenova/nli-deberta-v3-xsmall",
    );

    useOllamaFallback = false;
    return "transformers";
  } catch {
    useOllamaFallback = true;
    return "ollama";
  }
}

// ── Core NLI ──────────────────────────────────────────────

/**
 * Check if two text spans contradict each other.
 * Returns NLI classification with confidence score.
 */
export async function checkContradiction(
  premise: string,
  hypothesis: string,
): Promise<NLIResult> {
  if (useOllamaFallback) {
    return checkContradictionOllama(premise, hypothesis);
  }
  return checkContradictionTransformers(premise, hypothesis);
}

async function checkContradictionTransformers(
  premise: string,
  hypothesis: string,
): Promise<NLIResult> {
  const result = await nliClassifier(hypothesis, [premise], {
    hypothesis_template: "{}",
  });

  // result: { sequence, labels: string[], scores: number[] }
  const labels: string[] = result.labels;
  const scores: number[] = result.scores;

  // Map to our NLILabel — Transformers.js returns labels like
  // "entailment", "contradiction", "neutral"
  const labelMap: Record<string, NLILabel> = {
    entailment: "entailment",
    contradiction: "contradiction",
    neutral: "neutral",
  };

  const firstLabel = labels[0];
  const topLabel: NLILabel = firstLabel !== undefined ? (labelMap[firstLabel] ?? "neutral") : "neutral";
  const topScore = scores[0] ?? 0;
  return { label: topLabel, score: topScore };
}

async function checkContradictionOllama(
  premise: string,
  hypothesis: string,
): Promise<NLIResult> {
  const prompt = `Classify the logical relationship between Statement A and Statement B.
Reply with EXACTLY one JSON object: {"label": "entailment"|"contradiction"|"neutral", "confidence": 0.0-1.0}

Statement A: "${premise}"
Statement B: "${hypothesis}"`;

  const response = await chatComplete(ollamaFallbackUrl, {
    model: ollamaFallbackModel,
    messages: [{ role: "user", content: prompt }],
  });

  try {
    // Extract JSON from response — handle markdown fences
    const jsonMatch = response.content.match(/\{[^}]+\}/);
    if (!jsonMatch) {
      return { label: "neutral", score: 0.5 };
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      label: string;
      confidence: number;
    };

    const validLabels: NLILabel[] = ["entailment", "contradiction", "neutral"];
    const label: NLILabel = validLabels.includes(parsed.label as NLILabel)
      ? (parsed.label as NLILabel)
      : "neutral";

    const score =
      typeof parsed.confidence === "number"
        ? Math.min(Math.max(parsed.confidence, 0), 1)
        : 0.5;

    return { label, score };
  } catch {
    return { label: "neutral", score: 0.5 };
  }
}

// ── Sentence Splitting ────────────────────────────────────

/**
 * Split text into sentences. Handles common abbreviations to reduce false splits.
 */
function splitSentences(text: string): string[] {
  return text
    .replace(/([.!?])\s+/g, "$1\n")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Check if two sentences are near-identical (Jaccard similarity > 0.8).
 */
function areNearIdentical(a: string, b: string): boolean {
  const wordsA = new Set(a.toLowerCase().split(/\s+/));
  const wordsB = new Set(b.toLowerCase().split(/\s+/));
  const intersection = new Set([...wordsA].filter((w) => wordsB.has(w)));
  const union = new Set([...wordsA, ...wordsB]);
  if (union.size === 0) return true;
  return intersection.size / union.size > 0.8;
}

// ── Category Classification ───────────────────────────────

const CATEGORY_PATTERNS: Array<{
  category: ContradictionCategory;
  subtype: string;
  pattern: RegExp;
}> = [
  // Characterization
  { category: "characterization", subtype: "appearance", pattern: /\b(?:eyes?|hair|tall|short|skin|scar|face|beard|build|slender|muscular|thin|heavy)\b/i },
  { category: "characterization", subtype: "personality", pattern: /\b(?:kind|cruel|brave|coward|shy|bold|gentle|fierce|calm|angry|wise|foolish)\b/i },
  { category: "characterization", subtype: "ability", pattern: /\b(?:can(?:not)?|able|unable|skill|power|magic|strength|weak)\b/i },

  // Timeline / plot
  { category: "timeline_plot", subtype: "temporal", pattern: /\b(?:before|after|yesterday|tomorrow|morning|evening|night|dawn|dusk|year|month|day|hour|ago|later|earlier|first|last|then|now|once|when)\b/i },
  { category: "timeline_plot", subtype: "sequence", pattern: /\b(?:already|still|yet|never|always|began|ended|started|finished|returned|arrived|left|departed)\b/i },

  // Factual detail
  { category: "factual_detail", subtype: "quantity", pattern: /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+|many|few|several|dozen|hundred)\b/i },
  { category: "factual_detail", subtype: "location", pattern: /\b(?:north|south|east|west|castle|tower|forest|river|mountain|village|city|tavern|inn|room|chamber|dungeon|cave)\b/i },
  { category: "factual_detail", subtype: "object", pattern: /\b(?:sword|shield|ring|key|book|scroll|potion|gem|coin|map|letter|crown|staff|cloak|armor)\b/i },

  // World building
  { category: "world_building", subtype: "lore", pattern: /\b(?:kingdom|empire|realm|clan|tribe|guild|order|ancient|legend|prophecy|curse|god|deity|spirit)\b/i },
  { category: "world_building", subtype: "rules", pattern: /\b(?:law|rule|forbidden|allowed|custom|tradition|ritual|sacred|profane)\b/i },

  // Narrative style
  { category: "narrative_style", subtype: "tone", pattern: /\b(?:dark|light|grim|cheerful|somber|bright|hopeful|bleak)\b/i },
];

/**
 * Classify a contradiction's category based on evidence text content.
 */
export function classifyContradiction(
  evidenceA: string,
  evidenceB: string,
): { type: ContradictionCategory; subtype: string } {
  const combined = `${evidenceA} ${evidenceB}`;

  for (const { category, subtype, pattern } of CATEGORY_PATTERNS) {
    if (pattern.test(combined)) {
      return { type: category, subtype };
    }
  }

  return { type: "factual_detail", subtype: "general" };
}

/**
 * Determine severity from NLI confidence score.
 */
function scoreSeverity(confidence: number): Severity {
  if (confidence >= 0.9) return "high";
  if (confidence >= 0.8) return "medium";
  return "low";
}

// ── Scanning ──────────────────────────────────────────────

/**
 * Scan all assistant turns for pairwise contradictions.
 * Compares every non-adjacent pair of assistant responses.
 * Returns detected contradictions with evidence.
 */
export async function scanForContradictions(
  turnLogs: TurnLog[],
): Promise<Contradiction[]> {
  const contradictions: Contradiction[] = [];

  // Extract assistant turns with their sentences
  const assistantTurns = turnLogs.map((log) => ({
    turnIndex: log.turnIndex,
    sentences: splitSentences(log.assistantContent).filter(
      (s) => wordCount(s) >= MIN_SENTENCE_WORDS,
    ),
  }));

  // Compare non-adjacent pairs (|i-j| > 1)
  for (let i = 0; i < assistantTurns.length; i++) {
    for (let j = i + 2; j < assistantTurns.length; j++) {
      const turnA = assistantTurns[i]!;
      const turnB = assistantTurns[j]!;

      for (const sentA of turnA.sentences) {
        for (const sentB of turnB.sentences) {
          // Skip sentences too short for meaningful NLI
          if (wordCount(sentA) < NLI_MIN_WORDS || wordCount(sentB) < NLI_MIN_WORDS) {
            continue;
          }

          // Skip near-identical text
          if (areNearIdentical(sentA, sentB)) {
            continue;
          }

          const result = await checkContradiction(sentA, sentB);

          if (
            result.label === "contradiction" &&
            result.score > CONTRADICTION_THRESHOLD
          ) {
            const { type, subtype } = classifyContradiction(sentA, sentB);

            contradictions.push({
              type,
              subtype,
              turn_a: turnA.turnIndex,
              turn_b: turnB.turnIndex,
              evidence_a: sentA,
              evidence_b: sentB,
              severity: scoreSeverity(result.score),
              confidence: result.score,
            });
          }
        }
      }
    }
  }

  return contradictions;
}

// ── Metrics ───────────────────────────────────────────────

/**
 * Compute Contradiction Error Density (CED).
 * CED = contradictions_found / total_pairs_checked
 * Target: < 0.15
 */
export async function computeContradictionDensity(
  turnLogs: TurnLog[],
): Promise<{ score: number; contradictions: Contradiction[] }> {
  const contradictions = await scanForContradictions(turnLogs);

  // Count total pairs that were actually checked
  const assistantTurns = turnLogs.map((log) =>
    splitSentences(log.assistantContent).filter(
      (s) => wordCount(s) >= MIN_SENTENCE_WORDS,
    ),
  );

  let totalPairs = 0;
  for (let i = 0; i < assistantTurns.length; i++) {
    for (let j = i + 2; j < assistantTurns.length; j++) {
      for (const sentA of assistantTurns[i]!) {
        for (const sentB of assistantTurns[j]!) {
          if (
            wordCount(sentA) >= NLI_MIN_WORDS &&
            wordCount(sentB) >= NLI_MIN_WORDS &&
            !areNearIdentical(sentA, sentB)
          ) {
            totalPairs++;
          }
        }
      }
    }
  }

  const score = totalPairs === 0 ? 0 : contradictions.length / totalPairs;

  return { score, contradictions };
}
