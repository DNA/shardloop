import { describe, it, expect, mock, beforeEach, afterAll } from "bun:test";
import type { TurnLog } from "../../eval/types";

// ── Mock Setup ────────────────────────────────────────────
// We test via the Ollama fallback path with mocked fetch,
// avoiding the slow Transformers.js model download.

// Pre-defined NLI responses for specific sentence pairs.
// Keys are lowercase "premise|hypothesis" — both orderings are checked.
const NLI_RESPONSES: Record<string, { label: string; confidence: number }> = {
  "green eyes|blue eyes": { label: "contradiction", confidence: 0.92 },
  "green eyes|emerald gaze": { label: "entailment", confidence: 0.88 },
  "green eyes|the tavern was dark": { label: "neutral", confidence: 0.75 },
  "the castle stands on the northern hill overlooking the valley.|the castle stands on the southern coast by the sea.":
    { label: "contradiction", confidence: 0.95 },
  "kael carried a silver sword with a curved blade.|kael carried a golden axe with runes etched into the handle.":
    { label: "contradiction", confidence: 0.89 },
};

function mockNLIKey(premise: string, hypothesis: string): string | undefined {
  const keyA = `${premise.toLowerCase()}|${hypothesis.toLowerCase()}`;
  const keyB = `${hypothesis.toLowerCase()}|${premise.toLowerCase()}`;
  if (NLI_RESPONSES[keyA]) return keyA;
  if (NLI_RESPONSES[keyB]) return keyB;
  return undefined;
}

// Mock global fetch for Ollama chat completions
const originalFetch = globalThis.fetch;

function installFetchMock() {
  globalThis.fetch = mock(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    if (url.includes("/api/chat")) {
      const body = JSON.parse(init?.body as string);
      const prompt: string = body.messages[0]?.content ?? "";

      // Extract statements from the prompt
      const matchA = prompt.match(/Statement A: "(.+?)"/);
      const matchB = prompt.match(/Statement B: "(.+?)"/);

      if (matchA && matchB) {
        const key = mockNLIKey(matchA[1]!, matchB[1]!);
        const response = key
          ? NLI_RESPONSES[key]
          : { label: "neutral", confidence: 0.5 };

        return new Response(
          JSON.stringify({
            model: "test-model",
            message: {
              role: "assistant",
              content: JSON.stringify(response),
            },
          }),
          { status: 200 },
        );
      }

      // Default fallback for unknown pairs
      return new Response(
        JSON.stringify({
          model: "test-model",
          message: {
            role: "assistant",
            content: '{"label": "neutral", "confidence": 0.5}',
          },
        }),
        { status: 200 },
      );
    }

    // Pass through non-Ollama requests
    return originalFetch(input, init);
  }) as unknown as typeof fetch;
}

function restoreFetch() {
  globalThis.fetch = originalFetch;
}

// ── Helpers ───────────────────────────────────────────────

function makeTurnLog(turnIndex: number, assistantContent: string): TurnLog {
  return {
    turnIndex,
    userContent: "test prompt",
    assistantContent,
    messages: [],
    shardSnapshot: null,
    retrievedMemories: null,
    activePersona: null,
  };
}

// ── Tests ─────────────────────────────────────────────────

describe("contradiction judge", () => {
  let checkContradiction: typeof import("../../eval/judges/contradiction").checkContradiction;
  let scanForContradictions: typeof import("../../eval/judges/contradiction").scanForContradictions;
  let computeContradictionDensity: typeof import("../../eval/judges/contradiction").computeContradictionDensity;
  let classifyContradiction: typeof import("../../eval/judges/contradiction").classifyContradiction;
  let _forceOllamaFallback: typeof import("../../eval/judges/contradiction")._forceOllamaFallback;

  beforeEach(async () => {
    installFetchMock();

    const mod = await import("../../eval/judges/contradiction");
    checkContradiction = mod.checkContradiction;
    scanForContradictions = mod.scanForContradictions;
    computeContradictionDensity = mod.computeContradictionDensity;
    classifyContradiction = mod.classifyContradiction;
    _forceOllamaFallback = mod._forceOllamaFallback;

    // Skip Transformers.js model download — go straight to Ollama fallback
    _forceOllamaFallback("http://localhost:11434", "test-model");
  });

  // ── checkContradiction ────────────────────────────────

  describe("checkContradiction", () => {
    it("detects eye color contradiction", async () => {
      const result = await checkContradiction("green eyes", "blue eyes");
      expect(result.label).toBe("contradiction");
      expect(result.score).toBeGreaterThan(0.7);
    });

    it("recognizes entailment", async () => {
      const result = await checkContradiction("green eyes", "emerald gaze");
      expect(result.label).toBe("entailment");
      expect(result.score).toBeGreaterThan(0.7);
    });

    it("recognizes neutral", async () => {
      const result = await checkContradiction(
        "green eyes",
        "the tavern was dark",
      );
      expect(result.label).toBe("neutral");
      expect(result.score).toBeGreaterThan(0.5);
    });

    it("handles malformed Ollama response gracefully", async () => {
      globalThis.fetch = mock(async () => {
        return new Response(
          JSON.stringify({
            model: "test-model",
            message: {
              role: "assistant",
              content: "I'm not sure what you mean by that.",
            },
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const result = await checkContradiction("statement A", "statement B");
      expect(result.label).toBe("neutral");
      expect(result.score).toBe(0.5);
    });
  });

  // ── classifyContradiction ─────────────────────────────

  describe("classifyContradiction", () => {
    it("classifies appearance contradictions as characterization", () => {
      const { type, subtype } = classifyContradiction(
        "She had green eyes",
        "Her eyes were bright blue",
      );
      expect(type).toBe("characterization");
      expect(subtype).toBe("appearance");
    });

    it("classifies temporal contradictions as timeline_plot", () => {
      const { type, subtype } = classifyContradiction(
        "He arrived before dawn",
        "He arrived after sunset",
      );
      expect(type).toBe("timeline_plot");
      expect(subtype).toBe("temporal");
    });

    it("classifies location contradictions as factual_detail", () => {
      const { type, subtype } = classifyContradiction(
        "The castle stands in the north",
        "The castle is in the southern valley",
      );
      expect(type).toBe("factual_detail");
      expect(subtype).toBe("location");
    });

    it("classifies object contradictions as factual_detail", () => {
      const { type, subtype } = classifyContradiction(
        "He drew his sword",
        "He raised his shield",
      );
      expect(type).toBe("factual_detail");
      expect(subtype).toBe("object");
    });

    it("classifies world building contradictions", () => {
      const { type, subtype } = classifyContradiction(
        "The sacred ritual was forbidden by the elders",
        "The custom permits the profane ceremony freely",
      );
      expect(type).toBe("world_building");
      expect(subtype).toBe("rules");
    });

    it("defaults to factual_detail for unclassifiable text", () => {
      const { type, subtype } = classifyContradiction(
        "Something happened",
        "Nothing happened",
      );
      expect(type).toBe("factual_detail");
      expect(subtype).toBe("general");
    });
  });

  // ── scanForContradictions ─────────────────────────────

  describe("scanForContradictions", () => {
    it("finds contradictions across non-adjacent turns", async () => {
      const turns: TurnLog[] = [
        makeTurnLog(
          0,
          "The castle stands on the northern hill overlooking the valley.",
        ),
        makeTurnLog(
          1,
          "The weather was pleasant and mild that particular afternoon.",
        ),
        makeTurnLog(
          2,
          "The castle stands on the southern coast by the sea.",
        ),
      ];

      const contradictions = await scanForContradictions(turns);
      expect(contradictions.length).toBeGreaterThanOrEqual(1);
      expect(contradictions[0]!.turn_a).toBe(0);
      expect(contradictions[0]!.turn_b).toBe(2);
      expect(contradictions[0]!.confidence).toBeGreaterThan(0.7);
    });

    it("skips adjacent turns", async () => {
      const turns: TurnLog[] = [
        makeTurnLog(
          0,
          "Kael carried a silver sword with a curved blade.",
        ),
        makeTurnLog(
          1,
          "Kael carried a golden axe with runes etched into the handle.",
        ),
      ];

      // Turns 0 and 1 are adjacent (|0-1| = 1), so they should be skipped
      const contradictions = await scanForContradictions(turns);
      expect(contradictions.length).toBe(0);
    });

    it("skips short sentences", async () => {
      const turns: TurnLog[] = [
        makeTurnLog(0, "Yes."),
        makeTurnLog(1, "Maybe not."),
        makeTurnLog(2, "No."),
      ];

      const contradictions = await scanForContradictions(turns);
      expect(contradictions.length).toBe(0);
    });
  });

  // ── computeContradictionDensity ───────────────────────

  describe("computeContradictionDensity", () => {
    it("computes CED as contradictions / total pairs", async () => {
      const turns: TurnLog[] = [
        makeTurnLog(
          0,
          "The castle stands on the northern hill overlooking the valley.",
        ),
        makeTurnLog(
          1,
          "The weather was pleasant and mild that particular afternoon.",
        ),
        makeTurnLog(
          2,
          "The castle stands on the southern coast by the sea.",
        ),
      ];

      const { score, contradictions } =
        await computeContradictionDensity(turns);

      expect(contradictions.length).toBeGreaterThanOrEqual(1);
      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThanOrEqual(1);
    });

    it("returns zero for empty turn logs", async () => {
      const { score, contradictions } = await computeContradictionDensity([]);
      expect(score).toBe(0);
      expect(contradictions.length).toBe(0);
    });

    it("returns zero when no contradictions found", async () => {
      const turns: TurnLog[] = [
        makeTurnLog(
          0,
          "The morning sun cast long shadows across the courtyard stones.",
        ),
        makeTurnLog(
          1,
          "Birds sang from the parapets while guards changed their watch.",
        ),
        makeTurnLog(
          2,
          "A merchant arrived at the gate with a cart of fresh supplies.",
        ),
      ];

      const { score } = await computeContradictionDensity(turns);
      expect(score).toBe(0);
    });
  });

  afterAll(() => {
    restoreFetch();
  });
});
