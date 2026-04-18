import type { TurnLog, GroundTruth, NLIResult } from "../types";

type NLIChecker = (premise: string, hypothesis: string) => Promise<NLIResult>;

/**
 * Compute Entity Consistency score.
 *
 * For each entity in ground truth, checks whether the narrative's mentions
 * contradict the expected attributes. Uses the provided NLI checker function.
 *
 * EC = 1 - (contradictions / total_assertions_checked)
 * Target: > 0.90
 */
export async function computeEntityConsistency(
  turnLogs: TurnLog[],
  groundTruth: GroundTruth,
  nliCheck: NLIChecker,
): Promise<number> {
  const entities = groundTruth.entities;
  if (!entities || Object.keys(entities).length === 0) return 1.0;

  let totalChecks = 0;
  let contradictions = 0;

  const assistantTexts = turnLogs.map((t) => t.assistantContent);

  for (const [entityId, entity] of Object.entries(entities)) {
    const mentionTurns = findMentions(entityId, assistantTexts);
    if (mentionTurns.length === 0) continue;

    for (const [attrKey, attrValue] of Object.entries(entity.attributes)) {
      const premise = `${entityId} has ${attrKey.replace(/_/g, " ")} described as ${attrValue}`;

      for (const turnIdx of mentionTurns) {
        const sentences = splitSentences(assistantTexts[turnIdx] ?? "");
        const relevantSentences = sentences.filter((s) =>
          mentionsEntity(s, entityId),
        );

        for (const sentence of relevantSentences) {
          if (sentence.split(/\s+/).length < 5) continue;

          totalChecks++;
          const result = await nliCheck(premise, sentence);

          if (
            result.label === "contradiction" &&
            result.score > 0.7
          ) {
            contradictions++;
          }
        }
      }
    }
  }

  if (totalChecks === 0) return 1.0;
  return 1 - contradictions / totalChecks;
}

function findMentions(entityId: string, texts: string[]): number[] {
  const pattern = new RegExp(entityId.replace(/_/g, "[\\s_-]?"), "i");
  const indices: number[] = [];
  for (let i = 0; i < texts.length; i++) {
    if (pattern.test(texts[i] ?? "")) indices.push(i);
  }
  return indices;
}

function mentionsEntity(text: string, entityId: string): boolean {
  const pattern = new RegExp(entityId.replace(/_/g, "[\\s_-]?"), "i");
  return pattern.test(text);
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
