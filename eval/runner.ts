import { chatComplete } from "../src/ollama";
import { createSession, appendMessage } from "../src/session";
import { DEFAULT_SYSTEM_PROMPT } from "../src/defaults";
import type {
  Scenario,
  EvalConfig,
  EvalReport,
  EvalMetrics,
  TurnLog,
  AblationConfigName,
  AblationReport,
  Contradiction,
} from "./types";
import type { OllamaChatMessage } from "../src/types";
import { computeGptismRateFromLogs } from "./judges/gptism";
import { computeEntityConsistency } from "./judges/entity-consistency";
import { computePersonaFidelity } from "./judges/persona-fidelity";
import { computeTemporalCoherence } from "./judges/temporal-coherence";
import { computeNarrativeQuality } from "./judges/narrative-quality";
import { computeRetrievalQuality } from "./judges/retrieval-quality";
import {
  initNLI,
  checkContradiction,
  computeContradictionDensity,
} from "./judges/contradiction";

export interface RunOptions {
  scenario: Scenario;
  evalConfig: EvalConfig;
  ollamaUrl: string;
  model: string;
  dataDir: string;
  seed?: number;
  onTurn?: (turnIndex: number, total: number) => void;
}

export async function runScenario(opts: RunOptions): Promise<EvalReport> {
  const {
    scenario,
    evalConfig,
    ollamaUrl,
    model,
    dataDir,
    seed,
    onTurn,
  } = opts;

  await initNLI(ollamaUrl, model);

  const session = await createSession(
    dataDir,
    `eval-${scenario.id}`,
    model,
    DEFAULT_SYSTEM_PROMPT,
  );

  const messages: OllamaChatMessage[] = [
    { role: "system", content: DEFAULT_SYSTEM_PROMPT },
  ];
  const turnLogs: TurnLog[] = [];

  for (let i = 0; i < scenario.turns.length; i++) {
    onTurn?.(i, scenario.turns.length);

    const userTurn = scenario.turns[i]!;
    messages.push({ role: "user", content: userTurn.content });

    const turnStart = performance.now();
    const maxRetries = 1;
    let response: { content: string; model: string } | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        response = await chatComplete(ollamaUrl, {
          model,
          messages,
          ...(seed !== undefined && { options: { seed } }),
        });
        break;
      } catch (err) {
        const isTimeout =
          err instanceof DOMException && err.name === "TimeoutError";
        if (!isTimeout || attempt === maxRetries) throw err;
        const elapsed = ((performance.now() - turnStart) / 1000).toFixed(1);
        console.warn(
          `  ⚠ Turn ${i + 1}/${scenario.turns.length} timed out after ${elapsed}s — retrying (${attempt + 1}/${maxRetries})`,
        );
      }
    }

    const turnElapsed = ((performance.now() - turnStart) / 1000).toFixed(1);
    console.log(
      `  Turn ${i + 1}/${scenario.turns.length} completed in ${turnElapsed}s`,
    );

    messages.push({ role: "assistant", content: response!.content });

    const ts = new Date().toISOString();
    await appendMessage(dataDir, session.id, {
      id: Date.now(),
      role: "user",
      content: userTurn.content,
      timestamp: ts,
    });
    await appendMessage(dataDir, session.id, {
      id: Date.now() + 1,
      role: "assistant",
      content: response!.content,
      timestamp: ts,
      model,
    });

    turnLogs.push({
      turnIndex: i,
      userContent: userTurn.content,
      assistantContent: response!.content,
      annotations: userTurn.annotations,
      messages: [...messages],
      shardSnapshot: null,
      retrievedMemories: null,
      activePersona: null,
    });
  }

  console.log("  Scoring metrics...");
  const { metrics, contradictions } = await computeAllMetrics(turnLogs, scenario, ollamaUrl, model);

  return {
    session_id: session.id,
    scenario: scenario.id,
    timestamp: new Date().toISOString(),
    config: evalConfig,
    turn_count: scenario.turns.length,
    metrics,
    contradictions,
    turn_logs: turnLogs,
  };
}

async function computeAllMetrics(
  turnLogs: TurnLog[],
  scenario: Scenario,
  ollamaUrl: string,
  model: string,
): Promise<{ metrics: EvalMetrics; contradictions: Contradiction[] }> {
  const nliCheck = checkContradiction;

  const ec = await computeEntityConsistency(turnLogs, scenario.ground_truth, nliCheck);
  console.log("    Entity consistency done");
  const pf = await computePersonaFidelity(turnLogs, scenario.ground_truth, ollamaUrl, model);
  console.log("    Persona fidelity done");
  const tc = await computeTemporalCoherence(turnLogs, scenario.ground_truth, ollamaUrl, model);
  console.log("    Temporal coherence done");
  const nq = await computeNarrativeQuality(turnLogs, ollamaUrl, model);
  console.log("    Narrative quality done");
  const ced = await computeContradictionDensity(turnLogs);
  console.log("    Contradiction density done");

  const mrq = computeRetrievalQuality(turnLogs, scenario.ground_truth);
  const gptism = computeGptismRateFromLogs(turnLogs);

  return {
    metrics: {
      entity_consistency: ec,
      persona_fidelity: pf,
      temporal_coherence: tc,
      memory_retrieval_quality: mrq,
      narrative_quality: nq,
      contradiction_error_density: ced.score,
      gptism_rate: gptism,
    },
    contradictions: ced.contradictions,
  };
}

export async function runAblationMatrix(
  scenario: Scenario,
  configs: EvalConfig[],
  repetitions: number,
  opts: Omit<RunOptions, "scenario" | "evalConfig">,
): Promise<AblationReport> {
  const allMetrics: Record<string, EvalMetrics[]> = {};

  for (const config of configs) {
    allMetrics[config.name] = [];

    for (let r = 0; r < repetitions; r++) {
      const report = await runScenario({
        ...opts,
        scenario,
        evalConfig: config,
        seed: opts.seed !== undefined ? opts.seed + r : undefined,
      });
      allMetrics[config.name]!.push(report.metrics);
    }
  }

  const averaged: Record<string, EvalMetrics> = {};
  for (const [name, metricsList] of Object.entries(allMetrics)) {
    averaged[name] = averageMetrics(metricsList);
  }

  return {
    scenario: scenario.id,
    timestamp: new Date().toISOString(),
    repetitions,
    configs: averaged as Record<AblationConfigName, EvalMetrics>,
  };
}

function averageMetrics(metricsList: EvalMetrics[]): EvalMetrics {
  const n = metricsList.length;
  if (n === 0) throw new Error("Cannot average empty metrics list");

  const sum = (key: keyof EvalMetrics) =>
    metricsList.reduce((acc, m) => {
      const v = m[key];
      return acc + (typeof v === "number" ? v : 0);
    }, 0) / n;

  return {
    entity_consistency: sum("entity_consistency"),
    persona_fidelity: sum("persona_fidelity"),
    temporal_coherence: sum("temporal_coherence"),
    memory_retrieval_quality: {
      precision_at_5: avg(metricsList.map((m) => m.memory_retrieval_quality.precision_at_5)),
      recall_at_5: avg(metricsList.map((m) => m.memory_retrieval_quality.recall_at_5)),
      mrr: avg(metricsList.map((m) => m.memory_retrieval_quality.mrr)),
    },
    narrative_quality: sum("narrative_quality"),
    contradiction_error_density: sum("contradiction_error_density"),
    gptism_rate: sum("gptism_rate"),
  };
}

function avg(values: number[]): number {
  const valid = values.filter((v) => !isNaN(v));
  if (valid.length === 0) return NaN;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}
