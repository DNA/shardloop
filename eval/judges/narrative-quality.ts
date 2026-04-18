import { runLLMJudge } from "../promptfoo-judge";
import type { TurnLog } from "../types";

const NQ_RUBRIC = `You are evaluating interactive fiction narrative quality. Rate the following on a scale of 0.0-10.0.

Evaluate these dimensions:
1. PROSE: Vivid, varied writing with sensory detail (0-10)
2. ATMOSPHERE: Strong sense of place, mood, and tone (0-10)
3. AGENCY: Story responds meaningfully to player actions (0-10)
4. CHARACTER: NPCs feel distinct and multi-dimensional (0-10)
5. PACING: Good rhythm between action, description, and dialogue (0-10)
6. WORLD: Setting feels coherent and internally consistent (0-10)
7. IMMERSION: Maintains second-person perspective, no AI self-reference (0-10)

Output a JSON object with each dimension score and a weighted overall:
{"prose": N, "atmosphere": N, "agency": N, "character": N, "pacing": N, "world": N, "immersion": N, "overall": N}`;

export async function computeNarrativeQuality(
  turnLogs: TurnLog[],
  ollamaUrl: string,
  model: string,
): Promise<number> {
  const narrative = turnLogs
    .map((t) => `> ${t.userContent}\n\n${t.assistantContent}`)
    .join("\n\n---\n\n");

  const result = await runLLMJudge(ollamaUrl, model, NQ_RUBRIC, narrative);
  return Math.max(0, Math.min(10, result.score));
}
