import { chatComplete } from "../src/ollama";

export interface JudgeResult {
  score: number;
  raw: string;
}

/**
 * Run an LLM-as-judge evaluation using Ollama directly.
 *
 * Sends the rubric + content to the model and parses a numeric score
 * from the JSON response. Falls back to 0 if parsing fails.
 */
export async function runLLMJudge(
  ollamaUrl: string,
  model: string,
  rubric: string,
  content: string,
): Promise<JudgeResult> {
  const prompt = `${rubric}

--- BEGIN CONTENT ---
${content}
--- END CONTENT ---

Respond with ONLY a JSON object. No other text.`;

  const response = await chatComplete(ollamaUrl, {
    model,
    messages: [{ role: "user", content: prompt }],
  });

  return { score: extractScore(response.content), raw: response.content };
}

function extractScore(text: string): number {
  try {
    const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const parsed = JSON.parse(cleaned);
    if (typeof parsed.overall === "number") return parsed.overall;
    if (typeof parsed.score === "number") return parsed.score;

    const values = Object.values(parsed).filter(
      (v): v is number => typeof v === "number",
    );
    if (values.length > 0) {
      return values.reduce((a, b) => a + b, 0) / values.length;
    }
  } catch {
    const match = text.match(/(\d+(?:\.\d+)?)\s*\/\s*10/);
    if (match) return parseFloat(match[1]!);
  }
  return 0;
}
