import { resolve, dirname } from "node:path";
import { loadScenario, loadAllScenarios } from "./scenarios/index";
import { runScenario, runAblationMatrix } from "./runner";
import { saveReport } from "./report";
import { getAblationConfig, getAvailableConfigs } from "./config";
import { initNLI } from "./judges/contradiction";
import type { AblationConfigName } from "./types";

const SCENARIOS_DIR = resolve(dirname(import.meta.path), "scenarios");
const RESULTS_DIR = resolve(dirname(import.meta.path), "results");

const DEFAULT_OLLAMA = process.env.SHARDLOOP_OLLAMA ?? "http://localhost:11434";
const DEFAULT_MODEL = process.env.SHARDLOOP_MODEL ?? "gemma4:26b";
const DEFAULT_DATA_DIR = resolve(
  process.env.SHARDLOOP_DATA_DIR ?? `${process.env.HOME}/.shardloop`,
  "eval",
);

function parseArgs(args: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg.startsWith("--") && i + 1 < args.length) {
      result[arg.slice(2)] = args[i + 1]!;
      i++;
    }
  }
  return result;
}

async function runSingle(args: string[]) {
  const opts = parseArgs(args);
  const scenarioId = opts.scenario;
  if (!scenarioId) {
    console.error("Usage: bun eval/cli.ts run --scenario <id>");
    console.error("Available scenarios:");
    const all = await loadAllScenarios(SCENARIOS_DIR);
    all.forEach((s) => console.error(`  ${s.id} — ${s.name}`));
    process.exit(1);
  }

  const scenarioPath = resolve(SCENARIOS_DIR, `${scenarioId.replace(/_/g, "-")}.yaml`);
  const scenario = await loadScenario(scenarioPath);
  const model = opts.model ?? DEFAULT_MODEL;
  const config = getAblationConfig(
    (opts.config as AblationConfigName) ?? "baseline",
    model,
  );

  console.log(`Running scenario: ${scenario.name}`);
  console.log(`Config: ${config.name} | Model: ${model}`);
  console.log(`Turns: ${scenario.turns.length}\n`);

  const report = await runScenario({
    scenario,
    evalConfig: config,
    ollamaUrl: opts.ollama ?? DEFAULT_OLLAMA,
    model,
    dataDir: DEFAULT_DATA_DIR,
    seed: opts.seed ? parseInt(opts.seed) : undefined,
  });

  console.log("");
  const { jsonPath, mdPath } = await saveReport(report, RESULTS_DIR);
  console.log(`JSON report: ${jsonPath}`);
  console.log(`Markdown report: ${mdPath}`);
  printMetricsSummary(report.metrics);
}

async function runAll() {
  const scenarios = await loadAllScenarios(SCENARIOS_DIR);
  const model = DEFAULT_MODEL;

  console.log(`Running ${scenarios.length} scenarios with baseline config\n`);

  for (const scenario of scenarios) {
    console.log(`--- ${scenario.name} ---`);
    const config = getAblationConfig("baseline", model);

    const report = await runScenario({
      scenario,
      evalConfig: config,
      ollamaUrl: DEFAULT_OLLAMA,
      model,
      dataDir: DEFAULT_DATA_DIR,
    });

    const { jsonPath } = await saveReport(report, RESULTS_DIR);
    console.log(`Saved: ${jsonPath}`);
    printMetricsSummary(report.metrics);
    console.log("");
  }
}

async function runAblation(args: string[]) {
  const opts = parseArgs(args);
  const scenarioId = opts.scenario;
  if (!scenarioId) {
    console.error("Usage: bun eval/cli.ts ablation --scenario <id> [--reps N]");
    process.exit(1);
  }

  const scenarioPath = resolve(SCENARIOS_DIR, `${scenarioId.replace(/_/g, "-")}.yaml`);
  const scenario = await loadScenario(scenarioPath);
  const model = opts.model ?? DEFAULT_MODEL;
  const reps = parseInt(opts.reps ?? "3");
  const configs = getAvailableConfigs(model);

  console.log(`Ablation: ${scenario.name}`);
  console.log(`Configs: ${configs.map((c) => c.name).join(", ")}`);
  console.log(`Repetitions: ${reps}\n`);

  const report = await runAblationMatrix(scenario, configs, reps, {
    ollamaUrl: opts.ollama ?? DEFAULT_OLLAMA,
    model,
    dataDir: DEFAULT_DATA_DIR,
    seed: opts.seed ? parseInt(opts.seed) : undefined,
  });

  console.log("");
  const { jsonPath, mdPath } = await saveReport(report, RESULTS_DIR);
  console.log(`JSON report: ${jsonPath}`);
  console.log(`Markdown report: ${mdPath}`);
}

async function generateReport(args: string[]) {
  const opts = parseArgs(args);
  const jsonPath = opts.file;
  if (!jsonPath) {
    console.error("Usage: bun eval/cli.ts report --file <path-to-json>");
    process.exit(1);
  }

  const data = JSON.parse(await Bun.file(jsonPath).text());
  const { mdPath } = await saveReport(data, RESULTS_DIR);
  console.log(`Markdown report: ${mdPath}`);
}

async function testNLI() {
  console.log("Testing NLI backend...\n");

  const backend = await initNLI(DEFAULT_OLLAMA, DEFAULT_MODEL);
  console.log(`Backend: ${backend}\n`);

  const { checkContradiction } = await import("./judges/contradiction");

  const tests = [
    { a: "Varren has green eyes", b: "His blue eyes widened", expect: "contradiction" },
    { a: "Varren has green eyes", b: "The merchant's emerald gaze", expect: "entailment" },
    { a: "Varren has green eyes", b: "The tavern was dark", expect: "neutral" },
  ];

  for (const t of tests) {
    const result = await checkContradiction(t.a, t.b);
    const pass = result.label === t.expect ? "PASS" : "FAIL";
    console.log(`[${pass}] "${t.a}" vs "${t.b}"`);
    console.log(`  Expected: ${t.expect} | Got: ${result.label} (${result.score.toFixed(3)})\n`);
  }
}

function printMetricsSummary(m: import("./types").EvalMetrics) {
  console.log("Metrics:");
  console.log(`  EC:  ${fmt(m.entity_consistency)} (target > 0.90)`);
  console.log(`  PF:  ${fmt(m.persona_fidelity)} (target > 0.85)`);
  console.log(`  TC:  ${fmt(m.temporal_coherence)} (target > 0.90)`);
  console.log(`  NQ:  ${fmt(m.narrative_quality, 1)} (target > 7.0)`);
  console.log(`  CED: ${fmt(m.contradiction_error_density)} (target < 0.15)`);
  console.log(`  GPT: ${fmt(m.gptism_rate)} (target < 0.05)`);
}

function fmt(n: number, d = 2): string {
  return isNaN(n) ? "N/A" : n.toFixed(d);
}

// ── Main ───────────────────────────────────────────────────

const command = process.argv[2];
switch (command) {
  case "run":
    await runSingle(process.argv.slice(3));
    break;
  case "run-all":
    await runAll();
    break;
  case "ablation":
    await runAblation(process.argv.slice(3));
    break;
  case "report":
    await generateReport(process.argv.slice(3));
    break;
  case "nli-test":
    await testNLI();
    break;
  default:
    console.log("ShardLoop Eval CLI\n");
    console.log("Usage: bun eval/cli.ts <command>\n");
    console.log("Commands:");
    console.log("  run       Run a single scenario");
    console.log("  run-all   Run all scenarios with baseline config");
    console.log("  ablation  Run ablation matrix for a scenario");
    console.log("  report    Generate markdown from JSON report");
    console.log("  nli-test  Test NLI backend compatibility");
    break;
}
