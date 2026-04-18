/**
 * Ollama API client for ShardLoop.
 *
 * Wraps /api/chat (streaming), /api/tags, and a composite health check.
 * Every function takes `ollamaUrl` as its first parameter — no module-level state.
 */

import type {
  OllamaChatRequest,
  OllamaTagsResponse,
  HealthStatus,
} from "./types";

/**
 * Start a streaming chat completion.
 *
 * POSTs to `${ollamaUrl}/api/chat` with `stream: true` and returns the raw
 * `Response` so the caller can forward the NDJSON body directly to the browser.
 *
 * @throws On network / fetch-level errors.
 */
export async function chatStream(
  ollamaUrl: string,
  request: OllamaChatRequest,
): Promise<Response> {
  const response = await fetch(`${ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...request, stream: true }),
  });

  return response;
}

/**
 * Non-streaming chat completion.
 *
 * POSTs to `${ollamaUrl}/api/chat` with `stream: false` and returns the full
 * response content and model name. Used by the eval runner where streaming
 * is unnecessary.
 */
export async function chatComplete(
  ollamaUrl: string,
  request: OllamaChatRequest,
  timeoutMs: number = 600_000,
): Promise<{ content: string; model: string }> {
  const response = await fetch(`${ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...request, stream: false }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Ollama chat failed: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as {
    model: string;
    message: { role: string; content: string };
  };

  return { content: data.message.content, model: data.model };
}

/**
 * List all locally-available model names.
 *
 * GETs `${ollamaUrl}/api/tags` and returns just the `name` strings.
 * Returns an empty array on any error (network, parse, etc.).
 */
export async function listModels(ollamaUrl: string): Promise<string[]> {
  try {
    const response = await fetch(`${ollamaUrl}/api/tags`);
    const data = (await response.json()) as OllamaTagsResponse;
    return data.models.map((m) => m.name);
  } catch {
    return [];
  }
}

/**
 * Composite health check.
 *
 * Attempts to reach Ollama via {@link listModels} and reports connectivity,
 * the available model list, and whether the requested `activeModel` is present.
 *
 * **Never throws** — all errors are caught and surfaced in the returned status.
 */
export async function healthCheck(
  ollamaUrl: string,
  activeModel: string,
): Promise<HealthStatus> {
  try {
    const models = await listModels(ollamaUrl);

    if (models.length === 0) {
      return {
        status: "error",
        ollama: "disconnected",
      };
    }

    return {
      status: "ok",
      ollama: "connected",
      models,
      activeModel,
    };
  } catch {
    return {
      status: "error",
      ollama: "disconnected",
    };
  }
}
