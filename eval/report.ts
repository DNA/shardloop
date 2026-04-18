import type { EvalReport, AblationReport, EvalMetrics } from "./types";

export async function saveReport(
  report: EvalReport | AblationReport,
  outDir: string,
): Promise<{ jsonPath: string; mdPath: string }> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const name =
    "configs" in report
      ? `${timestamp}_${report.scenario}_ablation`
      : `${timestamp}_${report.scenario}_${report.config.name}`;

  await Bun.write(`${outDir}/.gitkeep`, "");

  const jsonPath = `${outDir}/${name}.json`;
  const mdPath = `${outDir}/${name}.md`;

  await Bun.write(jsonPath, JSON.stringify(report, null, 2));
  await Bun.write(mdPath, formatMarkdown(report));

  return { jsonPath, mdPath };
}

function formatMarkdown(report: EvalReport | AblationReport): string {
  if ("configs" in report) return formatAblationMarkdown(report);
  return formatEvalMarkdown(report);
}

function formatEvalMarkdown(r: EvalReport): string {
  const m = r.metrics;
  return `# Eval Report: ${r.scenario}

**Config:** ${r.config.name} | **Model:** ${r.config.model} | **Turns:** ${r.turn_count}
**Timestamp:** ${r.timestamp} | **Session:** ${r.session_id}

## Metrics

| Metric | Score | Target | Status |
|--------|-------|--------|--------|
| Entity Consistency (EC) | ${fmt(m.entity_consistency)} | > 0.90 | ${status(m.entity_consistency, 0.90)} |
| Persona Fidelity (PF) | ${fmt(m.persona_fidelity)} | > 0.85 | ${status(m.persona_fidelity, 0.85)} |
| Temporal Coherence (TC) | ${fmt(m.temporal_coherence)} | > 0.90 | ${status(m.temporal_coherence, 0.90)} |
| Memory Retrieval P@5 | ${fmt(m.memory_retrieval_quality.precision_at_5)} | > 0.70 | ${nanOr(m.memory_retrieval_quality.precision_at_5, 0.70)} |
| Memory Retrieval Recall@5 | ${fmt(m.memory_retrieval_quality.recall_at_5)} | > 0.70 | ${nanOr(m.memory_retrieval_quality.recall_at_5, 0.70)} |
| Memory Retrieval MRR | ${fmt(m.memory_retrieval_quality.mrr)} | > 0.70 | ${nanOr(m.memory_retrieval_quality.mrr, 0.70)} |
| Narrative Quality (NQ) | ${fmt(m.narrative_quality, 1)} | > 7.0 | ${status(m.narrative_quality, 7.0)} |
| Contradiction Density (CED) | ${fmt(m.contradiction_error_density)} | < 0.15 | ${statusInverse(m.contradiction_error_density, 0.15)} |
| GPT-ism Rate | ${fmt(m.gptism_rate)} | < 0.05 | ${statusInverse(m.gptism_rate, 0.05)} |

## Contradictions (${r.contradictions.length} found)

${r.contradictions.length === 0 ? "None detected." : r.contradictions.map((c, i) => `### ${i + 1}. ${c.type} / ${c.subtype} (${c.severity})

**Turn ${c.turn_a}:** "${c.evidence_a}"
**Turn ${c.turn_b}:** "${c.evidence_b}"
**Confidence:** ${fmt(c.confidence)}
`).join("\n")}
`;
}

function formatAblationMarkdown(r: AblationReport): string {
  const configs = Object.entries(r.configs);
  const header = "| Config | EC | PF | TC | NQ | CED | GPT-ism |";
  const sep = "|--------|------|------|------|------|------|---------|";
  const rows = configs
    .map(
      ([name, m]) =>
        `| ${name} | ${fmt(m.entity_consistency)} | ${fmt(m.persona_fidelity)} | ${fmt(m.temporal_coherence)} | ${fmt(m.narrative_quality, 1)} | ${fmt(m.contradiction_error_density)} | ${fmt(m.gptism_rate)} |`,
    )
    .join("\n");

  return `# Ablation Report: ${r.scenario}

**Repetitions:** ${r.repetitions} | **Timestamp:** ${r.timestamp}

## Comparison

${header}
${sep}
${rows}
`;
}

function fmt(n: number, scale = 2): string {
  if (n == null || isNaN(n)) return "N/A";
  return n.toFixed(scale);
}

function status(score: number, target: number): string {
  if (score == null || isNaN(score)) return "N/A";
  return score >= target ? "PASS" : "FAIL";
}

function statusInverse(score: number, target: number): string {
  if (score == null || isNaN(score)) return "N/A";
  return score <= target ? "PASS" : "FAIL";
}

function nanOr(score: number, target: number): string {
  if (score == null || isNaN(score)) return "N/A (Phase 2)";
  return status(score, target);
}
