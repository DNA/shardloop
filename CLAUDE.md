# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ShardLoop is a locally-hosted interactive fiction engine with multi-layered agentic memory. It solves LLM context loss in long storytelling sessions through vector retrieval, entity extraction, and dynamic NPC persona generation — all running 100% locally via Ollama.

**Current state:** Pre-implementation. `reference.ts` contains a working Phase 1 single-file prototype. `SPEC.md` is the authoritative technical specification. `EVAL.md` defines the evaluation framework.

## Tech Stack

- **Runtime:** Bun (not Node.js — use `Bun.serve()`, `bun:sqlite`, `Bun.file()`, `Bun.write()`)
- **Language:** TypeScript (strict)
- **LLM Backend:** Ollama (localhost, `/api/chat` for generation, `/api/embed` for embeddings)
- **Frontend:** Vue 3 via CDN (inline HTML template, no build step, no node_modules for UI)
- **Storage:** JSONL for turn history, SQLite (Bun built-in) for shards/personas, ChromaDB for vectors
- **Target:** Single-file executable via `bun build --compile`

## Setup

```bash
# One-time bootstrap (installs brew, mise, bun, ollama, pulls default model)
bash setup.sh

# Or manually:
mise install                   # install bun + ollama from .mise.toml
mise run ollama:pull           # pull default model
```

## Commands (via mise)

```bash
mise run dev                   # start dev server on :3000
mise run dev:opts -- --model dolphin-llama3:70b --port 8080
mise run build                 # compile to single executable
mise run health                # check server + Ollama connectivity
mise run ollama:serve          # start Ollama server
mise run ollama:pull           # pull the default model

# Direct bun (if not using mise tasks)
bun shardloop.ts
bun build --compile shardloop.ts --outfile shardloop

# Phase 2 prerequisite (not needed yet)
ollama pull nomic-embed-text   # embeddings model
```

## Architecture — The Four Phases

Each phase adds a memory layer. Phases are toggleable via `--no-memory`, `--no-shards`, `--no-personas` flags. Disabling a phase must not break earlier layers.

### Phase 1 — "Hello Dungeon" (Foundation)
Basic chat loop: Bun HTTP server → proxy to Ollama with streaming (NDJSON) → Vue 3 UI. Session persistence to `~/.shardloop/<session-id>/`.

### Phase 2 — "The Rememberer" (Vector Memory)
Each turn is embedded via Ollama and indexed in ChromaDB. Before generating, top-K similar past turns are retrieved and injected as `[RECALLED MEMORIES]`. Token budget: `text.length / 4` heuristic.

### Phase 3 — "ShardWeaver Local" (Entity Extraction)
Post-turn async LLM call extracts entities (characters, locations, items, factions, events, lore) into SQLite. Injected as `[WORLD STATE]` section. Uses `format: "json"` Ollama option.

### Phase 4 — "PersonaCore" (NPC Personas)
Auto-generates personality profiles when new character shards appear. Profiles include archetype, drive, flaw, speech style, trust level. Injected as `[ACTIVE NPC — Name]`.

### Context Assembly Order (final)
```
1. System Prompt         [fixed]
2. [WORLD STATE]         [Phase 3 — ShardStore]
3. [ACTIVE NPC — Name]   [Phase 4 — PersonaStore]
4. [RECALLED MEMORIES]   [Phase 2 — VectorStore]
5. [RECENT HISTORY]      [last N raw turns]
6. Current user message
```

## File Structure (target from SPEC.md)

```
shardloop.ts              — Entry point, CLI parsing, server bootstrap
src/
  types.ts                — Shared interfaces
  config.ts               — Configuration & defaults
  server.ts               — Bun HTTP server & routes
  ollama.ts               — Ollama API client (chat, embed, models)
  session.ts              — Session CRUD & persistence
  html.ts                 — Inline HTML/Vue template
  context-builder.ts      — Context window assembly (Phase 2+)
  vector-store.ts         — ChromaDB wrapper (Phase 2)
  embeddings.ts           — Embedding generation (Phase 2)
  shard-store.ts          — SQLite entity store (Phase 3)
  shard-extractor.ts      — LLM entity extraction (Phase 3)
  persona-store.ts        — SQLite persona storage (Phase 4)
  persona-generator.ts    — LLM persona generation (Phase 4)
```

## Key Design Decisions

- **Single-file origin:** `reference.ts` is the Phase 1 monolith. When building Phase 1 properly, decompose it into the `src/` structure above — but the reference is the behavioral spec.
- **Vue 3 inline:** The entire frontend is a template string returned by `html.ts`. No build tooling, no `.vue` files. Components use Composition API (`setup()`).
- **Streaming:** Ollama responses stream as NDJSON. The server proxies the raw stream to the browser. The Vue app parses line-by-line.
- **Session data lives at** `~/.shardloop/<session-id>/` with `session.json`, `history.jsonl`, and (later) `shards.sqlite`, `personas.sqlite`, `vectors.chromadb/`.
- **ChromaDB fallback:** If ChromaDB causes bundling issues with `bun build --compile`, fall back to SQLite + manual cosine similarity (see SPEC.md §8.3).
- **No native addons:** All deps must be bundleable for single-executable output.

## UI Design

Dark fantasy aesthetic. Key colors: background `#0a0a0f`→`#12121a`, accent purple `#8b5cf6`, text `#e8e4f0`. Fonts: Cinzel (headers), Crimson Pro (prose), JetBrains Mono (UI/labels) — all via Google Fonts CDN. See `reference.ts` for the complete CSS.

## Evaluation

`EVAL.md` defines a 5-dimension evaluation framework (Entity Consistency, Persona Fidelity, Temporal Coherence, Memory Retrieval Quality, Narrative Quality) with ablation testing across feature configurations. Based on ConStory-Bench taxonomy.
