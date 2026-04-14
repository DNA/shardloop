import { describe, it, expect, beforeEach, afterAll } from "bun:test";
import { mkdirSync, rmSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createSession,
  listSessions,
  loadSession,
  appendMessage,
  updateSession,
} from "../src/session";
import type { Message } from "../src/types";

const TEST_DIR = join(import.meta.dir, ".test-sessions");

beforeEach(() => {
  if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
  mkdirSync(TEST_DIR, { recursive: true });
});

afterAll(() => {
  if (existsSync(TEST_DIR)) rmSync(TEST_DIR, { recursive: true });
});

// ---------------------------------------------------------------------------
// createSession
// ---------------------------------------------------------------------------

describe("createSession", () => {
  it("creates directory, writes session.json, creates empty history.jsonl", async () => {
    const session = await createSession(TEST_DIR, "Quest", "llama3", "You are a DM.");
    const dir = join(TEST_DIR, session.id);

    expect(existsSync(dir)).toBe(true);
    expect(existsSync(join(dir, "session.json"))).toBe(true);
    expect(existsSync(join(dir, "history.jsonl"))).toBe(true);

    const historyContent = await Bun.file(join(dir, "history.jsonl")).text();
    expect(historyContent).toBe("");
  });

  it("generates valid UUID and sets timestamps", async () => {
    const before = new Date().toISOString();
    const session = await createSession(TEST_DIR, "Quest", "llama3", "You are a DM.");
    const after = new Date().toISOString();

    // UUID v4 format: 8-4-4-4-12 hex chars
    expect(session.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(session.name).toBe("Quest");
    expect(session.model).toBe("llama3");
    expect(session.systemPrompt).toBe("You are a DM.");
    expect(session.createdAt >= before).toBe(true);
    expect(session.createdAt <= after).toBe(true);
    expect(session.updatedAt).toBe(session.createdAt);
  });
});

// ---------------------------------------------------------------------------
// listSessions
// ---------------------------------------------------------------------------

describe("listSessions", () => {
  it("returns empty array for non-existent dir", async () => {
    const result = await listSessions(join(TEST_DIR, "does-not-exist"));
    expect(result).toEqual([]);
  });

  it("returns sessions sorted by updatedAt desc", async () => {
    const s1 = await createSession(TEST_DIR, "First", "llama3", "prompt");
    // Small delay so updatedAt differs
    await Bun.sleep(50);
    const s2 = await createSession(TEST_DIR, "Second", "llama3", "prompt");
    await Bun.sleep(50);
    const s3 = await createSession(TEST_DIR, "Third", "llama3", "prompt");

    const list = await listSessions(TEST_DIR);
    expect(list.length).toBe(3);
    expect(list[0]!.name).toBe("Third");
    expect(list[1]!.name).toBe("Second");
    expect(list[2]!.name).toBe("First");
  });

  it("skips invalid directories gracefully", async () => {
    await createSession(TEST_DIR, "Valid", "llama3", "prompt");

    // Create a directory with no session.json
    mkdirSync(join(TEST_DIR, "not-a-session"), { recursive: true });

    // Create a directory with malformed session.json
    const badDir = join(TEST_DIR, "bad-session");
    mkdirSync(badDir, { recursive: true });
    writeFileSync(join(badDir, "session.json"), "not valid json{{{");

    const list = await listSessions(TEST_DIR);
    expect(list.length).toBe(1);
    expect(list[0]!.name).toBe("Valid");
  });
});

// ---------------------------------------------------------------------------
// loadSession
// ---------------------------------------------------------------------------

describe("loadSession", () => {
  it("returns session + empty history for new session", async () => {
    const created = await createSession(TEST_DIR, "Quest", "llama3", "prompt");
    const { session, history } = await loadSession(TEST_DIR, created.id);

    expect(session.id).toBe(created.id);
    expect(session.name).toBe("Quest");
    expect(history).toEqual([]);
  });

  it("throws for non-existent session id", async () => {
    expect(loadSession(TEST_DIR, "nonexistent-id")).rejects.toThrow("Session not found");
  });
});

// ---------------------------------------------------------------------------
// appendMessage
// ---------------------------------------------------------------------------

describe("appendMessage", () => {
  it("appends JSONL line and updates session.json updatedAt", async () => {
    const session = await createSession(TEST_DIR, "Quest", "llama3", "prompt");
    const originalUpdatedAt = session.updatedAt;

    await Bun.sleep(50);

    const turn: Message = {
      id: 1,
      role: "user",
      content: "I enter the dungeon.",
      timestamp: new Date().toISOString(),
    };
    await appendMessage(TEST_DIR, session.id, turn);

    // Check JSONL file
    const historyRaw = await Bun.file(join(TEST_DIR, session.id, "history.jsonl")).text();
    const lines = historyRaw.trim().split("\n");
    expect(lines.length).toBe(1);
    expect(JSON.parse(lines[0]!)).toEqual(turn);

    // Check updatedAt changed
    const updatedSession = await Bun.file(join(TEST_DIR, session.id, "session.json")).json();
    expect(updatedSession.updatedAt > originalUpdatedAt).toBe(true);
  });

  it("multiple turns create multiple JSONL lines", async () => {
    const session = await createSession(TEST_DIR, "Quest", "llama3", "prompt");

    const turns: Message[] = [
      { id: 1, role: "user", content: "Hello", timestamp: new Date().toISOString() },
      { id: 2, role: "assistant", content: "Welcome!", timestamp: new Date().toISOString(), model: "llama3" },
      { id: 3, role: "user", content: "I look around", timestamp: new Date().toISOString() },
    ];

    for (const turn of turns) {
      await appendMessage(TEST_DIR, session.id, turn);
    }

    const historyRaw = await Bun.file(join(TEST_DIR, session.id, "history.jsonl")).text();
    const lines = historyRaw.trim().split("\n");
    expect(lines.length).toBe(3);

    for (let i = 0; i < turns.length; i++) {
      expect(JSON.parse(lines[i]!)).toEqual(turns[i]);
    }
  });
});

// ---------------------------------------------------------------------------
// loadSession after appendMessage
// ---------------------------------------------------------------------------

describe("loadSession after appendMessage", () => {
  it("returns correct history with all turns", async () => {
    const session = await createSession(TEST_DIR, "Quest", "llama3", "prompt");

    const turns: Message[] = [
      { id: 1, role: "user", content: "I draw my sword", timestamp: new Date().toISOString() },
      { id: 2, role: "assistant", content: "The blade gleams...", timestamp: new Date().toISOString(), model: "llama3", tokenCount: 42 },
    ];

    for (const turn of turns) {
      await appendMessage(TEST_DIR, session.id, turn);
    }

    const { session: loaded, history } = await loadSession(TEST_DIR, session.id);
    expect(loaded.id).toBe(session.id);
    expect(history.length).toBe(2);
    expect(history[0]).toEqual(turns[0]);
    expect(history[1]).toEqual(turns[1]);
  });
});

// ---------------------------------------------------------------------------
// updateSession
// ---------------------------------------------------------------------------

describe("updateSession", () => {
  it("merges partial updates and preserves other fields", async () => {
    const session = await createSession(TEST_DIR, "Quest", "llama3", "Original prompt");
    const originalCreatedAt = session.createdAt;

    await Bun.sleep(50);

    const updated = await updateSession(TEST_DIR, session.id, {
      name: "Epic Quest",
      systemPrompt: "New prompt",
    });

    expect(updated.name).toBe("Epic Quest");
    expect(updated.model).toBe("llama3"); // preserved
    expect(updated.systemPrompt).toBe("New prompt");
    expect(updated.createdAt).toBe(originalCreatedAt); // preserved
    expect(updated.updatedAt > session.updatedAt).toBe(true);

    // Verify persisted to disk
    const fromDisk = await Bun.file(join(TEST_DIR, session.id, "session.json")).json();
    expect(fromDisk.name).toBe("Epic Quest");
    expect(fromDisk.model).toBe("llama3");
  });
});
