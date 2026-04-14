// Session CRUD and JSONL persistence for ShardLoop
import { join } from "node:path";
import { mkdirSync, readdirSync } from "node:fs";
import type { Session, Message } from "./types";

/**
 * Create a new session with its directory and initial files.
 */
export async function createSession(
  baseDir: string,
  name: string,
  model: string,
  systemPrompt: string,
): Promise<Session> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const session: Session = {
    id,
    name,
    model,
    systemPrompt,
    createdAt: now,
    updatedAt: now,
  };

  const sessionDir = join(baseDir, id);
  mkdirSync(sessionDir, { recursive: true });

  await Bun.write(join(sessionDir, "session.json"), JSON.stringify(session, null, 2));
  await Bun.write(join(sessionDir, "history.jsonl"), "");

  return session;
}

/**
 * List all sessions, sorted by updatedAt descending (newest first).
 * Returns empty array if baseDir doesn't exist or contains no valid sessions.
 */
export async function listSessions(baseDir: string): Promise<Session[]> {
  if (!(await Bun.file(baseDir).exists())) {
    // readdirSync would throw on non-existent dir; check via stat
    try {
      readdirSync(baseDir);
    } catch {
      return [];
    }
  }

  let entries: string[];
  try {
    entries = readdirSync(baseDir);
  } catch {
    return [];
  }

  const sessions: Session[] = [];

  for (const entry of entries) {
    const sessionFile = Bun.file(join(baseDir, entry, "session.json"));
    if (await sessionFile.exists()) {
      try {
        const session: Session = await sessionFile.json();
        sessions.push(session);
      } catch {
        // Skip directories with invalid session.json
      }
    }
  }

  sessions.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return sessions;
}

/**
 * Load a session and its full turn history.
 * Throws if the session directory or session.json doesn't exist.
 */
export async function loadSession(
  baseDir: string,
  id: string,
): Promise<{ session: Session; history: Message[] }> {
  const sessionPath = join(baseDir, id, "session.json");
  const historyPath = join(baseDir, id, "history.jsonl");

  const sessionFile = Bun.file(sessionPath);
  if (!(await sessionFile.exists())) {
    throw new Error(`Session not found: ${id}`);
  }

  const session: Session = await sessionFile.json();

  const history: Message[] = [];
  const historyFile = Bun.file(historyPath);
  if (await historyFile.exists()) {
    const raw = await historyFile.text();
    if (raw.trim().length > 0) {
      for (const line of raw.trim().split("\n")) {
        history.push(JSON.parse(line));
      }
    }
  }

  return { session, history };
}

/**
 * Append a turn to the session's history.jsonl and update the session's updatedAt timestamp.
 */
export async function appendMessage(
  baseDir: string,
  sessionId: string,
  turn: Message,
): Promise<void> {
  const historyPath = join(baseDir, sessionId, "history.jsonl");
  const sessionPath = join(baseDir, sessionId, "session.json");

  // Append the turn as a JSONL line
  const historyFile = Bun.file(historyPath);
  const existing = (await historyFile.exists()) ? await historyFile.text() : "";
  const newContent = existing + JSON.stringify(turn) + "\n";
  await Bun.write(historyPath, newContent);

  // Update session.json updatedAt
  const sessionFile = Bun.file(sessionPath);
  const session: Session = await sessionFile.json();
  session.updatedAt = new Date().toISOString();
  await Bun.write(sessionPath, JSON.stringify(session, null, 2));
}

/**
 * Partially update a session's mutable fields (name, model, systemPrompt).
 * Returns the updated session.
 */
export async function updateSession(
  baseDir: string,
  id: string,
  updates: Partial<Pick<Session, "name" | "model" | "systemPrompt">>,
): Promise<Session> {
  const sessionPath = join(baseDir, id, "session.json");
  const sessionFile = Bun.file(sessionPath);

  if (!(await sessionFile.exists())) {
    throw new Error(`Session not found: ${id}`);
  }

  const session: Session = await sessionFile.json();

  if (updates.name !== undefined) session.name = updates.name;
  if (updates.model !== undefined) session.model = updates.model;
  if (updates.systemPrompt !== undefined) session.systemPrompt = updates.systemPrompt;
  session.updatedAt = new Date().toISOString();

  await Bun.write(sessionPath, JSON.stringify(session, null, 2));
  return session;
}
