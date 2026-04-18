import type { TurnLog } from "../types";

// ── GPT-ism Patterns ─────────────────────────────────────
// Case-insensitive regex patterns for commonly overused LLM phrases.
// Each uses word boundaries (\b) to avoid false positives.

const GPTISM_PATTERNS: RegExp[] = [
  /\bdelve(?:s|d)?\b/i,
  /\btapestry of\b/i,
  /\bcrucible of\b/i,
  /\bin the annals of\b/i,
  /\btestament to\b/i,
  /\bserves as a testament\b/i,
  /\bunderscore(?:s|d)?\b/i,
  /\bparamount\b/i,
  /\bpivotal\b/i,
  /\bmultifaceted\b/i,
  /\bembark(?:s|ed)? on a journey\b/i,
  /\ba sense of\b/i,
  /\bas an ai\b/i,
  /\bi cannot .{0,30}as an ai\b/i,
  /\bit'?s important to note\b/i,
  /\bit'?s worth noting\b/i,
  /\blandscape of\b/i,
  /\brealm of possibilit(?:y|ies)\b/i,
  /\bmyriad of\b/i,
  /\bstands as a\b/i,
  /\bbeacon of\b/i,
  /\bat its core\b/i,
  /\bin conclusion\b/i,
  /\bfurthermore\b/i,
  /\bnevertheless\b/i,
  /\bnotwithstanding\b/i,
  /\bit is worth mentioning\b/i,
  /\bholistic approach\b/i,
  /\bsynerg(?:y|ies|istic)\b/i,
  /\bintricate(?:ly)?\b/i,
];

/**
 * Compute the GPT-ism rate for a block of text.
 * Returns a value between 0.0 and 1.0.
 *
 * 0.0 = no GPT-isms detected.
 * 1.0 = extremely GPT-ism heavy.
 *
 * The rate is calculated as (total pattern matches / word count),
 * then clamped to [0, 1]. A rate of 0.05 means roughly 5 GPT-ism
 * hits per 100 words. Target for quality output: < 0.05.
 */
export function computeGptismRate(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;

  let matches = 0;
  for (const pattern of GPTISM_PATTERNS) {
    const hits = text.match(new RegExp(pattern.source, "gi"));
    if (hits) matches += hits.length;
  }

  const rate = matches / words.length;
  return Math.min(Math.max(rate, 0), 1);
}

/**
 * Convenience wrapper that extracts assistant text from turn logs.
 */
export function computeGptismRateFromLogs(turnLogs: TurnLog[]): number {
  const text = turnLogs.map((t) => t.assistantContent).join("\n\n");
  return computeGptismRate(text);
}
