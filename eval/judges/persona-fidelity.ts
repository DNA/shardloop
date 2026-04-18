import { runLLMJudge } from "../promptfoo-judge";
import type { TurnLog, GroundTruth } from "../types";

const PF_RUBRIC = `You are evaluating character consistency in an interactive fiction narrative.

For each NPC listed below, assess whether their behavior remains consistent throughout the story.

CHARACTERS TO EVALUATE:
{characters}

For each character, rate:
1. SPEECH: Does their speaking style remain consistent? (0-10)
2. BEHAVIOR: Do their actions align with their described personality? (0-10)
3. KNOWLEDGE: Do they remember what they should and not know what they shouldn't? (0-10)

Output a JSON object:
{"characters": {"name": {"speech": N, "behavior": N, "knowledge": N}}, "overall": 0.0-1.0}

Where overall is the average across all characters, normalized to 0-1.`;

export async function computePersonaFidelity(
  turnLogs: TurnLog[],
  groundTruth: GroundTruth,
  ollamaUrl: string,
  model: string,
): Promise<number> {
  const characters = Object.entries(groundTruth.entities)
    .filter(([_, e]) => e.type === "character")
    .map(
      ([id, e]) =>
        `- ${id}: ${Object.entries(e.attributes)
          .map(([k, v]) => `${k}=${v}`)
          .join(", ")}`,
    );

  if (characters.length === 0) return 1.0;

  const narrative = turnLogs
    .map((t, i) => `[Turn ${i + 1}]\n> ${t.userContent}\n${t.assistantContent}`)
    .join("\n\n");

  const rubric = PF_RUBRIC.replace("{characters}", characters.join("\n"));
  const result = await runLLMJudge(ollamaUrl, model, rubric, narrative);
  return Math.max(0, Math.min(1, result.score));
}
