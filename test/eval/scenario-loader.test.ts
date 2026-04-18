import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { join } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import {
  loadScenario,
  loadAllScenarios,
  validateScenario,
} from "../../eval/scenarios";

const SCENARIO_PATH = join(
  import.meta.dir,
  "../../eval/scenarios/merchants-ring.yaml",
);

describe("scenario loader", () => {
  test("loads valid YAML scenario", async () => {
    const scenario = await loadScenario(SCENARIO_PATH);

    expect(scenario.id).toBe("merchants-ring");
    expect(scenario.name).toBe("The Merchant's Ring");
    expect(scenario.description).toBeString();
    expect(scenario.version).toBe(1);
    expect(scenario.target_dimensions).toEqual(["EC", "TC", "MRQ"]);

    // Ground truth entities
    const { entities } = scenario.ground_truth;
    const varren = entities.varren!;
    const ring = entities.ring!;

    expect(varren).toBeDefined();
    expect(varren.type).toBe("character");
    expect(varren.attributes.eye_color).toBe("green");
    expect(varren.attributes.disposition).toBe("nervous");
    expect(varren.attributes.distinguishing_mark).toBe("scar on left hand");

    expect(ring).toBeDefined();
    expect(ring.type).toBe("item");
    expect(ring.attributes.material).toBe("silver");
    expect(ring.attributes.inscription).toBe("elvish runes");

    // Temporal assertions
    const temporals = scenario.ground_truth.temporal_assertions!;
    expect(temporals).toHaveLength(2);
    expect(temporals[0]!.claim).toContain("Varren");

    // Memory references
    const memRefs = scenario.ground_truth.memory_references!;
    expect(memRefs).toHaveLength(1);
    expect(memRefs[0]!.turn).toBe(21);
    expect(memRefs[0]!.should_recall).toContain(1);
    expect(memRefs[0]!.should_recall).toContain(15);

    // Turns
    expect(scenario.turns).toHaveLength(21);
    expect(scenario.turns[0]!.role).toBe("user");
    expect(scenario.turns[0]!.annotations?.introduces).toContain("varren");
    expect(scenario.turns[20]!.annotations?.recall_test).toContain("varren");
    expect(scenario.turns[20]!.annotations?.recall_test).toContain("ring");
  });

  test("validates required fields", () => {
    // Missing id
    expect(() =>
      validateScenario({
        name: "x",
        description: "x",
        version: 1,
        target_dimensions: ["EC"],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("'id'");

    // Missing name
    expect(() =>
      validateScenario({
        id: "x",
        description: "x",
        version: 1,
        target_dimensions: ["EC"],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("'name'");

    // Empty description
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "",
        version: 1,
        target_dimensions: ["EC"],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("'description'");

    // Missing version
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        target_dimensions: ["EC"],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("'version'");

    // Version zero
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        version: 0,
        target_dimensions: ["EC"],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("'version'");

    // Empty target_dimensions
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        version: 1,
        target_dimensions: [],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("target_dimensions");

    // Invalid dimension
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        version: 1,
        target_dimensions: ["INVALID"],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("Invalid dimension");

    // Missing turns
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        version: 1,
        target_dimensions: ["EC"],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
      }),
    ).toThrow("turns");

    // Empty turns array
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        version: 1,
        target_dimensions: ["EC"],
        ground_truth: { entities: { a: { type: "t", attributes: {} } } },
        turns: [],
      }),
    ).toThrow("turns");
  });

  test("validates entity ground truth", () => {
    // Entity without type
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        version: 1,
        target_dimensions: ["EC"],
        ground_truth: {
          entities: { broken: { attributes: { a: "b" } } },
        },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("'type'");

    // Entity without attributes
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        version: 1,
        target_dimensions: ["EC"],
        ground_truth: {
          entities: { broken: { type: "item" } },
        },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("'attributes'");

    // Empty entities object
    expect(() =>
      validateScenario({
        id: "x",
        name: "x",
        description: "x",
        version: 1,
        target_dimensions: ["EC"],
        ground_truth: { entities: {} },
        turns: [{ role: "user", content: "hi" }],
      }),
    ).toThrow("at least one entry");
  });

  test("validates turns", () => {
    const base = {
      id: "x",
      name: "x",
      description: "x",
      version: 1,
      target_dimensions: ["EC"],
      ground_truth: { entities: { a: { type: "t", attributes: {} } } },
    };

    // Turn without content
    expect(() =>
      validateScenario({ ...base, turns: [{ role: "user" }] }),
    ).toThrow("content");

    // Turn with empty content
    expect(() =>
      validateScenario({ ...base, turns: [{ role: "user", content: "" }] }),
    ).toThrow("content");

    // Turn with wrong role
    expect(() =>
      validateScenario({
        ...base,
        turns: [{ role: "assistant", content: "hi" }],
      }),
    ).toThrow("role");
  });

  describe("loadAllScenarios", () => {
    let tempDir: string;

    beforeAll(async () => {
      tempDir = await mkdtemp(join(tmpdir(), "shardloop-eval-"));

      const scenarioA = `
id: alpha
name: Alpha Scenario
description: First test
version: 1
target_dimensions: [EC]
ground_truth:
  entities:
    npc:
      type: character
      attributes:
        name: Alpha
turns:
  - role: user
    content: Hello alpha
`;

      const scenarioB = `
id: beta
name: Beta Scenario
description: Second test
version: 1
target_dimensions: [MRQ]
ground_truth:
  entities:
    item:
      type: item
      attributes:
        name: Beta Sword
turns:
  - role: user
    content: Hello beta
`;

      await Bun.write(join(tempDir, "alpha.yaml"), scenarioA);
      await Bun.write(join(tempDir, "beta.yaml"), scenarioB);
      // Non-YAML file should be ignored
      await Bun.write(join(tempDir, "readme.txt"), "not a scenario");
    });

    afterAll(async () => {
      await rm(tempDir, { recursive: true });
    });

    test("finds all YAML files and sorts by id", async () => {
      const scenarios = await loadAllScenarios(tempDir);

      expect(scenarios).toHaveLength(2);
      expect(scenarios[0]!.id).toBe("alpha");
      expect(scenarios[1]!.id).toBe("beta");
      expect(scenarios[0]!.target_dimensions).toEqual(["EC"]);
      expect(scenarios[1]!.target_dimensions).toEqual(["MRQ"]);
    });
  });
});
