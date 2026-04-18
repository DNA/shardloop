import { describe, it, expect } from "bun:test";
import { computeGptismRate, computeGptismRateFromLogs } from "../../eval/judges/gptism";
import type { TurnLog } from "../../eval/types";

describe("computeGptismRate", () => {
  it("flags known GPT-isms", () => {
    const text = `
      Let us delve into the tapestry of this multifaceted world.
      It's important to note that this stands as a testament to the
      pivotal role played by the beacon of hope. Furthermore, the
      landscape of possibilities is paramount. At its core, this
      holistic approach underscores the myriad of challenges we face.
      In conclusion, the crucible of destiny awaits.
    `;
    const rate = computeGptismRate(text);
    expect(rate).toBeGreaterThan(0.05);
  });

  it("returns low score for clean prose", () => {
    const text = `
      The torchlight flickered against damp stone walls. Kael drew his
      blade and pressed forward through the narrow corridor. Water dripped
      from the ceiling in a steady rhythm, echoing through the darkness
      ahead. He could smell iron and old rot. Something moved in the
      shadows — a scraping sound, like claws on rock. He tightened his
      grip on the hilt and kept walking.
    `;
    const rate = computeGptismRate(text);
    expect(rate).toBeLessThan(0.02);
  });

  it("handles empty text", () => {
    expect(computeGptismRate("")).toBe(0);
    expect(computeGptismRate("   ")).toBe(0);
  });

  it("handles text with no GPT-isms", () => {
    const text = `
      "Where are we going?" she asked.
      "North," he said. "Past the river."
      "And then?"
      "Then we find the keep. Or what's left of it."
      She nodded and pulled her cloak tighter.
    `;
    const rate = computeGptismRate(text);
    expect(rate).toBeCloseTo(0, 2);
  });

  it("detects AI self-reference", () => {
    const text = "As an AI language model, I cannot provide information about that topic.";
    const rate = computeGptismRate(text);
    expect(rate).toBeGreaterThan(0);
  });

  it("case insensitive", () => {
    const rateUpper = computeGptismRate("DELVE into the TAPESTRY of the PARAMOUNT world");
    const rateLower = computeGptismRate("delve into the tapestry of the paramount world");
    expect(rateUpper).toBeGreaterThan(0);
    expect(rateUpper).toBeCloseTo(rateLower, 5);
  });
});

describe("computeGptismRateFromLogs", () => {
  it("extracts assistant content from turn logs", () => {
    const logs: TurnLog[] = [
      {
        turnIndex: 0,
        userContent: "Tell me about the castle",
        assistantContent: "Let us delve into the tapestry of this multifaceted realm.",
        messages: [],
        shardSnapshot: null,
        retrievedMemories: null,
        activePersona: null,
      },
      {
        turnIndex: 1,
        userContent: "What about the king?",
        assistantContent: "It's important to note that the king stands as a beacon of hope.",
        messages: [],
        shardSnapshot: null,
        retrievedMemories: null,
        activePersona: null,
      },
    ];
    const rate = computeGptismRateFromLogs(logs);
    expect(rate).toBeGreaterThan(0.05);
  });
});
