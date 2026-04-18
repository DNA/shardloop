import type { EvalConfig, AblationConfigName } from "./types";
import { ABLATION_CONFIGS } from "./types";

export function getAblationConfig(
  name: AblationConfigName,
  model: string,
): EvalConfig {
  const base = ABLATION_CONFIGS.find((c) => c.name === name);
  if (!base) throw new Error(`Unknown ablation config: ${name}`);
  return { ...base, model };
}

export function getAllAblationConfigs(model: string): EvalConfig[] {
  return ABLATION_CONFIGS.map((c) => ({ ...c, model }));
}

export function getAvailableConfigs(model: string): EvalConfig[] {
  // Phase 1: only baseline is meaningful
  // Phase 2+: vectors_only becomes available
  // Phase 3+: shards_only, vectors_shards become available
  // Phase 4: full becomes available
  return [getAblationConfig("baseline", model)];
}
