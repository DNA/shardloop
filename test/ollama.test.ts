import { describe, it, expect, afterEach } from "bun:test";
import { chatStream, listModels, healthCheck } from "../src/ollama";

const OLLAMA_URL = "http://localhost:11434";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

/** Assign a mock fetch without TS complaining about missing `preconnect`. */
function mockFetch(fn: (input: any, init?: any) => Promise<Response>): void {
  globalThis.fetch = fn as typeof fetch;
}

// ---------------------------------------------------------------------------
// chatStream
// ---------------------------------------------------------------------------
describe("chatStream", () => {
  it("sends correct URL, method, headers, and body", async () => {
    const captured: { url: string; init: RequestInit } = {} as any;

    mockFetch(async (input: any, init?: any) => {
      captured.url = typeof input === "string" ? input : input.toString();
      captured.init = init;
      return new Response("{}", { status: 200 });
    });

    const request = {
      model: "llama3",
      messages: [{ role: "user" as const, content: "hello" }],
    };

    const res = await chatStream(OLLAMA_URL, request);

    expect(captured.url).toBe(`${OLLAMA_URL}/api/chat`);
    expect(captured.init.method).toBe("POST");
    expect(captured.init.headers).toEqual({
      "Content-Type": "application/json",
    });

    const body = JSON.parse(captured.init.body as string);
    expect(body.model).toBe("llama3");
    expect(body.messages).toEqual([{ role: "user", content: "hello" }]);
    expect(body.stream).toBe(true);

    expect(res).toBeInstanceOf(Response);
  });

  it("returns the raw Response object", async () => {
    const fakeBody = '{"message":{"content":"hi"},"done":false}';
    mockFetch(async () => new Response(fakeBody, { status: 200 }));

    const res = await chatStream(OLLAMA_URL, {
      model: "llama3",
      messages: [{ role: "user" as const, content: "test" }],
    });

    expect(res).toBeInstanceOf(Response);
    const text = await res.text();
    expect(text).toBe(fakeBody);
  });

  it("propagates network errors", async () => {
    mockFetch(async () => {
      throw new Error("connection refused");
    });

    expect(
      chatStream(OLLAMA_URL, {
        model: "llama3",
        messages: [{ role: "user" as const, content: "fail" }],
      }),
    ).rejects.toThrow("connection refused");
  });
});

// ---------------------------------------------------------------------------
// listModels
// ---------------------------------------------------------------------------
describe("listModels", () => {
  it("parses model names from /api/tags response", async () => {
    mockFetch(async () =>
      new Response(
        JSON.stringify({
          models: [
            { name: "llama3:latest", size: 100, digest: "abc", modified_at: "" },
            { name: "mistral:7b", size: 200, digest: "def", modified_at: "" },
          ],
        }),
        { status: 200 },
      ),
    );

    const models = await listModels(OLLAMA_URL);
    expect(models).toEqual(["llama3:latest", "mistral:7b"]);
  });

  it("returns empty array on network error", async () => {
    mockFetch(async () => {
      throw new Error("network error");
    });

    const models = await listModels(OLLAMA_URL);
    expect(models).toEqual([]);
  });

  it("returns empty array on invalid JSON", async () => {
    mockFetch(async () => new Response("not json", { status: 200 }));

    const models = await listModels(OLLAMA_URL);
    expect(models).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// healthCheck
// ---------------------------------------------------------------------------
describe("healthCheck", () => {
  it('returns "ok" status when Ollama responds with models', async () => {
    mockFetch(async () =>
      new Response(
        JSON.stringify({
          models: [
            { name: "llama3:latest", size: 100, digest: "abc", modified_at: "" },
          ],
        }),
        { status: 200 },
      ),
    );

    const status = await healthCheck(OLLAMA_URL, "llama3:latest");

    expect(status.status).toBe("ok");
    expect(status.ollama).toBe("connected");
    expect(status.models).toEqual(["llama3:latest"]);
  });

  it('returns "error" status when Ollama is down', async () => {
    mockFetch(async () => {
      throw new Error("ECONNREFUSED");
    });

    const status = await healthCheck(OLLAMA_URL, "llama3:latest");

    expect(status.status).toBe("error");
    expect(status.ollama).toBe("disconnected");
    expect(status.models).toBeUndefined();
  });

  it("includes activeModel in response", async () => {
    mockFetch(async () =>
      new Response(
        JSON.stringify({
          models: [
            { name: "llama3:latest", size: 100, digest: "abc", modified_at: "" },
            { name: "mistral:7b", size: 200, digest: "def", modified_at: "" },
          ],
        }),
        { status: 200 },
      ),
    );

    const status = await healthCheck(OLLAMA_URL, "mistral:7b");

    expect(status.activeModel).toBe("mistral:7b");
  });

  it('returns "error" when listModels returns empty (Ollama up but no models)', async () => {
    mockFetch(async () =>
      new Response(JSON.stringify({ models: [] }), { status: 200 }),
    );

    const status = await healthCheck(OLLAMA_URL, "llama3:latest");

    expect(status.status).toBe("error");
    expect(status.ollama).toBe("disconnected");
  });
});
