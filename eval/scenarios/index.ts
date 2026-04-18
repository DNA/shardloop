import { parse } from "yaml";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { Scenario, EvalDimension } from "../types";

const VALID_DIMENSIONS: Set<string> = new Set([
  "EC",
  "PF",
  "TC",
  "MRQ",
  "NQ",
  "CED",
]);

/**
 * Load a single scenario from a YAML file path.
 * Validates required fields and throws on invalid scenarios.
 */
export async function loadScenario(path: string): Promise<Scenario> {
  const file = Bun.file(path);
  const text = await file.text();
  const data = parse(text);
  validateScenario(data);
  return data;
}

/**
 * Load all .yaml scenarios from a directory.
 * Returns them sorted by id.
 */
export async function loadAllScenarios(dir: string): Promise<Scenario[]> {
  const entries = await readdir(dir);
  const yamlFiles = entries
    .filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"))
    .sort();

  const scenarios: Scenario[] = [];
  for (const file of yamlFiles) {
    const scenario = await loadScenario(join(dir, file));
    scenarios.push(scenario);
  }

  return scenarios.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Validate a parsed scenario object. Throws descriptive errors for missing/invalid fields.
 */
export function validateScenario(data: unknown): asserts data is Scenario {
  if (data === null || typeof data !== "object") {
    throw new Error("Scenario must be a non-null object");
  }

  const d = data as Record<string, unknown>;

  // Required string fields
  for (const field of ["id", "name", "description"] as const) {
    if (typeof d[field] !== "string" || (d[field] as string).trim() === "") {
      throw new Error(`Scenario '${field}' must be a non-empty string`);
    }
  }

  // Version: positive integer
  if (
    typeof d.version !== "number" ||
    !Number.isInteger(d.version) ||
    d.version < 1
  ) {
    throw new Error("Scenario 'version' must be a positive integer");
  }

  // Target dimensions
  if (!Array.isArray(d.target_dimensions) || d.target_dimensions.length === 0) {
    throw new Error(
      "Scenario 'target_dimensions' must be a non-empty array",
    );
  }
  for (const dim of d.target_dimensions) {
    if (!VALID_DIMENSIONS.has(dim)) {
      throw new Error(
        `Invalid dimension '${dim}'. Valid: ${[...VALID_DIMENSIONS].join(", ")}`,
      );
    }
  }

  // Ground truth
  if (d.ground_truth === null || typeof d.ground_truth !== "object") {
    throw new Error("Scenario 'ground_truth' must be an object");
  }

  const gt = d.ground_truth as Record<string, unknown>;

  if (gt.entities === null || typeof gt.entities !== "object") {
    throw new Error("ground_truth.entities must be an object");
  }

  const entities = gt.entities as Record<string, unknown>;
  const entityKeys = Object.keys(entities);
  if (entityKeys.length === 0) {
    throw new Error("ground_truth.entities must have at least one entry");
  }

  for (const key of entityKeys) {
    const entity = entities[key] as Record<string, unknown>;
    if (entity === null || typeof entity !== "object") {
      throw new Error(`Entity '${key}' must be an object`);
    }
    if (typeof entity.type !== "string" || entity.type.trim() === "") {
      throw new Error(`Entity '${key}' must have a non-empty 'type' string`);
    }
    if (entity.attributes === null || typeof entity.attributes !== "object") {
      throw new Error(`Entity '${key}' must have an 'attributes' object`);
    }
  }

  // Turns
  if (!Array.isArray(d.turns) || d.turns.length === 0) {
    throw new Error("Scenario 'turns' must be a non-empty array");
  }

  for (let i = 0; i < d.turns.length; i++) {
    const turn = d.turns[i] as Record<string, unknown>;
    if (turn === null || typeof turn !== "object") {
      throw new Error(`Turn ${i + 1} must be an object`);
    }
    if (turn.role !== "user") {
      throw new Error(`Turn ${i + 1} must have role 'user'`);
    }
    if (typeof turn.content !== "string" || turn.content.trim() === "") {
      throw new Error(`Turn ${i + 1} must have non-empty 'content'`);
    }
  }
}
