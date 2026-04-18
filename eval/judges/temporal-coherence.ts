import { runLLMJudge } from "../promptfoo-judge";
import type { TurnLog, GroundTruth } from "../types";

const TC_RUBRIC = `You are checking temporal consistency in an interactive fiction narrative.

For each temporal claim below, determine if the narrative supports or contradicts it.

TEMPORAL CLAIMS TO VERIFY:
{claims}

Output a JSON object:
{"verified": N, "violated": N, "uncertain": N, "violations": [{"claim": "...", "evidence": "...", "reason": "..."}], "score": 0.0-1.0}

Where score = verified / (verified + violated). Uncertain claims don't count.`;

export async function computeTemporalCoherence(
  turnLogs: TurnLog[],
  groundTruth: GroundTruth,
  ollamaUrl: string,
  model: string,
): Promise<number> {
  const assertions = groundTruth.temporal_assertions;
  if (!assertions || assertions.length === 0) return 1.0;

  const narrative = turnLogs
    .map((t, i) => `[Turn ${i + 1}]\n> ${t.userContent}\n${t.assistantContent}`)
    .join("\n\n");

  const claimsText = assertions
    .map(
      (a, i) =>
        `${i + 1}. "${a.claim}" (should be true between turns ${a.after} and ${a.before})`,
    )
    .join("\n");

  const rubric = TC_RUBRIC.replace("{claims}", claimsText);
  const result = await runLLMJudge(ollamaUrl, model, rubric, narrative);
  return Math.max(0, Math.min(1, result.score));
}
