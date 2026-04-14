import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
} from "bun:test";
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { Config } from "../src/types.ts";
import { createServer } from "../src/server.ts";

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

const TEST_DIR = join(import.meta.dir, ".test-server-data");
// A port we'll never actually hit — Ollama calls are intercepted by fetch mock
const FAKE_OLLAMA = "http://ollama-test.invalid:11434";

const testConfig: Config = {
  model: "test-model",
  port: 0, // let OS assign a random port
  ollamaUrl: FAKE_OLLAMA,
  dataDir: TEST_DIR,
};

let server: ReturnType<typeof Bun.serve>;
let baseUrl: string;
const originalFetch = globalThis.fetch;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Wrap the real fetch so Ollama URLs are intercepted, everything else passes through. */
function installFetchMock(
  handler: (url: string, init?: RequestInit) => Promise<Response>,
): void {
  globalThis.fetch = ((input: any, init?: any) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.startsWith(FAKE_OLLAMA)) {
      return handler(url, init);
    }
    // Real request (to our test server) — use the original fetch
    return originalFetch(input, init);
  }) as typeof fetch;
}

function restoreFetch(): void {
  globalThis.fetch = originalFetch;
}

// ---------------------------------------------------------------------------
// Setup / Teardown
// ---------------------------------------------------------------------------

beforeAll(() => {
  if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
  mkdirSync(TEST_DIR, { recursive: true });

  server = createServer(testConfig);
  baseUrl = `http://localhost:${server.port}`;
});

afterEach(() => {
  restoreFetch();
});

afterAll(() => {
  server.stop(true);
  if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
});

// ---------------------------------------------------------------------------
// GET / — fallback HTML (no dist/)
// ---------------------------------------------------------------------------

describe("GET / (no dist/)", () => {
  it("returns fallback HTML mentioning vite dev", async () => {
    const res = await fetch(`${baseUrl}/`);

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");

    const html = await res.text();
    expect(html).toContain("ShardLoop");
    expect(html).toContain("bunx vite dev");
  });
});

// ---------------------------------------------------------------------------
// GET /api/health
// ---------------------------------------------------------------------------

describe("GET /api/health", () => {
  it("returns 200 with ok status when Ollama is up", async () => {
    installFetchMock(async (url) => {
      if (url.includes("/api/tags")) {
        return new Response(
          JSON.stringify({
            models: [
              { name: "test-model", size: 100, digest: "abc", modified_at: "" },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response("", { status: 404 });
    });

    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);

    const data = (await res.json()) as any;
    expect(data.status).toBe("ok");
    expect(data.ollama).toBe("connected");
    expect(data.models).toContain("test-model");
  });

  it("returns 503 when Ollama is down", async () => {
    installFetchMock(async () => {
      throw new Error("ECONNREFUSED");
    });

    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(503);

    const data = (await res.json()) as any;
    expect(data.status).toBe("error");
    expect(data.ollama).toBe("disconnected");
  });
});

// ---------------------------------------------------------------------------
// POST /api/sessions
// ---------------------------------------------------------------------------

describe("POST /api/sessions", () => {
  it("creates a session and returns 201", async () => {
    const res = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test Quest" }),
    });

    expect(res.status).toBe(201);

    const session = (await res.json()) as any;
    expect(session.name).toBe("Test Quest");
    expect(session.model).toBe("test-model"); // falls back to config.model
    expect(session.id).toBeTruthy();
    expect(session.createdAt).toBeTruthy();
  });

  it("uses provided model and systemPrompt overrides", async () => {
    const res = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Custom",
        model: "custom-model",
        systemPrompt: "Be a pirate.",
      }),
    });

    expect(res.status).toBe(201);

    const session = (await res.json()) as any;
    expect(session.model).toBe("custom-model");
    expect(session.systemPrompt).toBe("Be a pirate.");
  });
});

// ---------------------------------------------------------------------------
// GET /api/sessions
// ---------------------------------------------------------------------------

describe("GET /api/sessions", () => {
  it("lists created sessions", async () => {
    const res = await fetch(`${baseUrl}/api/sessions`);

    expect(res.status).toBe(200);

    const sessions = (await res.json()) as any;
    expect(Array.isArray(sessions)).toBe(true);
    // We created at least 2 sessions in the POST tests above
    expect(sessions.length).toBeGreaterThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// GET /api/sessions/:id
// ---------------------------------------------------------------------------

describe("GET /api/sessions/:id", () => {
  it("loads a session with its history", async () => {
    // Create a fresh session
    const createRes = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Loadable" }),
    });
    const created = (await createRes.json()) as any;

    const res = await fetch(`${baseUrl}/api/sessions/${created.id}`);
    expect(res.status).toBe(200);

    const data = (await res.json()) as any;
    expect(data.session.id).toBe(created.id);
    expect(data.session.name).toBe("Loadable");
    expect(Array.isArray(data.history)).toBe(true);
    expect(data.history.length).toBe(0); // brand new session
  });

  it("returns 404 for non-existent session", async () => {
    const res = await fetch(`${baseUrl}/api/sessions/nonexistent-id-12345`);

    expect(res.status).toBe(404);

    const data = (await res.json()) as any;
    expect(data.error).toContain("Session not found");
  });
});

// ---------------------------------------------------------------------------
// POST /api/chat — Ollama proxy
// ---------------------------------------------------------------------------

describe("POST /api/chat", () => {
  it("proxies to Ollama and returns NDJSON stream", async () => {
    const ndjsonLines = [
      JSON.stringify({ model: "test-model", message: { role: "assistant", content: "Hello" }, done: false }),
      JSON.stringify({ model: "test-model", message: { role: "assistant", content: " there" }, done: false }),
      JSON.stringify({ model: "test-model", message: { role: "assistant", content: "" }, done: true }),
    ].join("\n");

    installFetchMock(async (url) => {
      if (url.includes("/api/chat")) {
        return new Response(ndjsonLines, { status: 200 });
      }
      return new Response("", { status: 404 });
    });

    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "test-model",
        messages: [{ role: "user", content: "Hello" }],
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/x-ndjson");
    expect(res.headers.get("cache-control")).toBe("no-cache");

    const body = await res.text();
    expect(body).toContain('"done":false');
    expect(body).toContain('"done":true');
  });

  it("returns 502 when Ollama is unreachable", async () => {
    installFetchMock(async () => {
      throw new Error("connection refused");
    });

    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "test-model",
        messages: [{ role: "user", content: "Hello" }],
      }),
    });

    expect(res.status).toBe(502);

    const data = (await res.json()) as any;
    expect(data.error).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Unknown route — 404 JSON
// ---------------------------------------------------------------------------

describe("Unknown routes", () => {
  it("returns 404 JSON for unknown API routes", async () => {
    const res = await fetch(`${baseUrl}/api/nonexistent`);

    expect(res.status).toBe(404);

    const data = (await res.json()) as any;
    expect(data.error).toBe("Not found");
  });
});
