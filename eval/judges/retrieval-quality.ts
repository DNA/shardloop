import type { TurnLog, GroundTruth, RetrievalMetrics } from "../types";

/**
 * Compute Memory Retrieval Quality metrics.
 *
 * Phase 1: Returns NaN for all metrics (no vector memory yet).
 * Phase 2+: Computes P@K, Recall@K, MRR from retrievedMemories in turn logs.
 */
export function computeRetrievalQuality(
  turnLogs: TurnLog[],
  groundTruth: GroundTruth,
): RetrievalMetrics {
  const refs = groundTruth.memory_references;
  if (!refs || refs.length === 0) {
    return { precision_at_5: NaN, recall_at_5: NaN, mrr: NaN };
  }

  const K = 5;
  let totalPrecision = 0;
  let totalRecall = 0;
  let totalMRR = 0;
  let validRefs = 0;

  for (const ref of refs) {
    const log = turnLogs[ref.turn];
    if (!log?.retrievedMemories) continue;

    validRefs++;
    const retrieved = log.retrievedMemories.slice(0, K);
    const retrievedTurns = new Set(retrieved.map((m) => m.turnIndex));
    const relevant = new Set(ref.should_recall);

    let relevantInTopK = 0;
    let firstRelevantRank = Infinity;

    for (let i = 0; i < retrieved.length; i++) {
      if (relevant.has(retrieved[i]!.turnIndex)) {
        relevantInTopK++;
        if (i < firstRelevantRank) firstRelevantRank = i;
      }
    }

    totalPrecision += relevantInTopK / K;
    totalRecall += relevant.size > 0 ? relevantInTopK / relevant.size : 0;
    totalMRR += firstRelevantRank < Infinity ? 1 / (firstRelevantRank + 1) : 0;
  }

  if (validRefs === 0) {
    return { precision_at_5: NaN, recall_at_5: NaN, mrr: NaN };
  }

  return {
    precision_at_5: totalPrecision / validRefs,
    recall_at_5: totalRecall / validRefs,
    mrr: totalMRR / validRefs,
  };
}
