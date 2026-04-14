/**
 * Bun HTTP server for ShardLoop Phase 1.
 *
 * Uses Bun's built-in routing pattern with per-method handlers.
 */

import { join, extname } from "node:path";
import type { Config, OllamaChatMessage } from "./types.ts";
import { chatStream, healthCheck } from "./ollama.ts";
import {
  createSession,
  listSessions,
  loadSession,
  appendMessage,
} from "./session.ts";
import { DEFAULT_SYSTEM_PROMPT } from "./defaults.ts";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function errorResponse(error: string, status: number): Response {
  return jsonResponse({ error }, status);
}

/**
 * Create a ShardLoop HTTP server using Bun's route-based pattern.
 */
export function createServer(config: Config): ReturnType<typeof Bun.serve> {
  const distDir = join(process.cwd(), "dist");

  return Bun.serve({
    port: config.port,

    routes: {
      "/api/chat": {
        POST: (req: Request) => handleChat(req, config),
      },
      "/api/health": {
        GET: () => handleHealth(config),
      },
      "/api/sessions": {
        POST: (req: Request) => handleCreateSession(req, config),
        GET: () => handleListSessions(config),
      },
      "/api/sessions/:id": {
        GET: (req: Request) => handleGetSession((req as any).params.id, config),
      },
    },

    // Fallback: static files or 404
    fetch(req: Request): Promise<Response> | Response {
      const path = new URL(req.url).pathname;

      if (path.startsWith("/api/")) {
        return errorResponse("Not found", 404);
      }

      return handleStatic(path, distDir);
    },
  });
}

// ---------------------------------------------------------------------------
// Route handlers
// ---------------------------------------------------------------------------

async function handleChat(req: Request, config: Config): Promise<Response> {
  try {
    const body = await req.json();
    const {
      model,
      messages,
      sessionId,
    } = body as {
      model: string;
      messages: OllamaChatMessage[];
      stream?: boolean;
      sessionId?: string;
    };

    // Persist user message if session tracking is active
    if (sessionId && messages.length > 0) {
      const lastMsg = messages.at(-1);
      if (lastMsg?.role === "user") {
        await appendMessage(config.dataDir, sessionId, {
          id: Date.now(),
          role: "user",
          content: lastMsg.content,
          timestamp: new Date().toISOString(),
        });
      }
    }

    const ollamaRes = await chatStream(config.ollamaUrl, { model, messages });

    const streamHeaders = {
      "Content-Type": "application/x-ndjson",
      "Transfer-Encoding": "chunked",
      "Cache-Control": "no-cache",
    };

    // If we need to track assistant response, tee the stream
    if (sessionId && ollamaRes.body) {
      const [browserStream, collectorStream] = ollamaRes.body.tee();
      collectAssistantResponse(collectorStream, config, sessionId, model);
      return new Response(browserStream, { status: 200, headers: streamHeaders });
    }

    return new Response(ollamaRes.body, { status: 200, headers: streamHeaders });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Chat proxy error";
    return errorResponse(message, 502);
  }
}

/**
 * Read the tee'd NDJSON stream in the background to collect the full
 * assistant response, then persist it as a message.
 */
async function collectAssistantResponse(
  stream: ReadableStream<Uint8Array>,
  config: Config,
  sessionId: string,
  model: string,
): Promise<void> {
  try {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let fullContent = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const text = decoder.decode(value, { stream: true });
      for (const line of text.split("\n")) {
        if (!line.trim()) continue;
        try {
          const chunk = JSON.parse(line);
          if (chunk.message?.content) {
            fullContent += chunk.message.content;
          }
        } catch {
          // Skip malformed lines
        }
      }
    }

    if (fullContent) {
      await appendMessage(config.dataDir, sessionId, {
        id: Date.now(),
        role: "assistant",
        content: fullContent,
        timestamp: new Date().toISOString(),
        model,
      });
    }
  } catch {
    // Best-effort persistence — don't break the stream
  }
}

async function handleHealth(config: Config): Promise<Response> {
  try {
    const status = await healthCheck(config.ollamaUrl, config.model);
    const httpStatus = status.status === "ok" ? 200 : 503;
    return jsonResponse(status, httpStatus);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Health check failed";
    return errorResponse(message, 503);
  }
}

async function handleCreateSession(
  req: Request,
  config: Config,
): Promise<Response> {
  try {
    const body = await req.json();
    const {
      name = "Untitled Session",
      model,
      systemPrompt,
    } = body as {
      name?: string;
      model?: string;
      systemPrompt?: string;
    };

    const session = await createSession(
      config.dataDir,
      name,
      model ?? config.model,
      systemPrompt ?? DEFAULT_SYSTEM_PROMPT,
    );

    return jsonResponse(session, 201);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create session";
    return errorResponse(message, 500);
  }
}

async function handleListSessions(config: Config): Promise<Response> {
  try {
    const sessions = await listSessions(config.dataDir);
    return jsonResponse(sessions);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to list sessions";
    return errorResponse(message, 500);
  }
}

async function handleGetSession(
  id: string,
  config: Config,
): Promise<Response> {
  try {
    const result = await loadSession(config.dataDir, id);
    return jsonResponse(result);
  } catch (err) {
    if (err instanceof Error && err.message.includes("Session not found")) {
      return errorResponse("Session not found", 404);
    }
    const message =
      err instanceof Error ? err.message : "Failed to load session";
    return errorResponse(message, 500);
  }
}

async function handleStatic(
  path: string,
  distDir: string,
): Promise<Response> {
  // Try serving from dist/
  const filePath =
    path === "/" ? join(distDir, "index.html") : join(distDir, path);

  const file = Bun.file(filePath);
  if (await file.exists()) {
    const ext = extname(filePath);
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
    return new Response(file, {
      headers: { "Content-Type": contentType },
    });
  }

  // SPA fallback: serve index.html for non-file routes
  const indexFile = Bun.file(join(distDir, "index.html"));
  if (await indexFile.exists()) {
    return new Response(indexFile, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  // No dist/ — dev mode fallback
  return new Response(
    `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>ShardLoop</title></head>
<body style="background:#0a0a0f;color:#e8e4f0;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
<div style="text-align:center">
<h1>ShardLoop</h1>
<p>Run <code style="background:#1e1e2e;padding:4px 8px;border-radius:4px">bunx vite dev</code> for development</p>
</div>
</body></html>`,
    {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    },
  );
}
