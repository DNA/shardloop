# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ShardLoop is a locally-hosted interactive fiction engine with multi-layered agentic memory. It solves LLM context loss in long storytelling sessions through vector retrieval, entity extraction, and dynamic NPC persona generation — all running 100% locally via Ollama.

**Current state:** Phase 1 implemented. `reference.ts` is the behavioral reference. `src/` contains the modular implementation. `SPEC.md` is the authoritative technical specification. `EVAL.md` defines the evaluation framework.

## Hard Rules

- **No JSX/TSX.** Ever. Vue components must be `.vue` SFC files with `<template>`, `<script setup>`, `<style>`.
- **No native addons.** All deps must be bundleable for `bun build --compile`.

## Tech Stack

- **Runtime:** Bun (not Node.js — use `Bun.serve()`, `bun:sqlite`, `Bun.file()`, `Bun.write()`)
- **Language:** TypeScript 6 (strict mode), TS7 native preview as canary
- **LLM Backend:** Ollama (localhost, `/api/chat` for generation, `/api/embed` for embeddings)
- **Frontend:** Vue 3 SFC + Vite + Tailwind CSS v4 (`@tailwindcss/vite` plugin) + VueUse (`@vueuse/core`)
- **Storage:** JSONL for turn history, SQLite (Bun built-in) for shards/personas, ChromaDB for vectors
- **Testing:** `bun:test` for unit/integration, `@playwright/test` for E2E browser tests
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
# Development
mise run dev                   # start Bun API server on :3000
mise run dev:ui                # start Vite frontend on :5173 (HMR, proxies /api to :3000)
mise run dev:opts -- --model dolphin-llama3:70b --port 8080
mise run health                # check server + Ollama connectivity

# Testing
mise run test                  # unit + integration tests (bun test)
mise run test:watch            # tests in watch mode
mise run test:e2e              # Playwright browser tests
mise run test:all              # all tests (unit + integration + e2e)

# Type checking
mise run typecheck             # TypeScript 6 (tsc --noEmit)
mise run typecheck:canary      # TypeScript 7 native preview (tsgo --noEmit)

# Building
mise run build:ui              # build frontend to dist/
mise run build                 # build frontend + compile to single executable

# Ollama
mise run ollama:serve          # start Ollama server
mise run ollama:pull           # pull the default model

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

## File Structure

```
shardloop.ts              — Entry point, CLI parsing, server bootstrap
vite.config.ts            — Vite: Vue plugin, Tailwind plugin, API proxy
playwright.config.ts      — Playwright E2E test config
src/
  types.ts                — Shared TypeScript interfaces
  config.ts               — Configuration & defaults
  server.ts               — Bun HTTP server & routes
  ollama.ts               — Ollama API client (chat, embed, models)
  session.ts              — Session CRUD & persistence
  ui/                     — Frontend (Vite + Vue 3 SFC)
    index.html            — Vite entry HTML
    main.ts               — Vue app bootstrap
    style.css             — Tailwind imports + @theme
    App.vue               — Root component
    components/           — Vue SFC components
  defaults.ts             — Shared constants (DEFAULT_MODEL, DEFAULT_SYSTEM_PROMPT)
  context-builder.ts      — Context window assembly (Phase 2+)
  vector-store.ts         — ChromaDB wrapper (Phase 2)
  embeddings.ts           — Embedding generation (Phase 2)
  shard-store.ts          — SQLite entity store (Phase 3)
  shard-extractor.ts      — LLM entity extraction (Phase 3)
  persona-store.ts        — SQLite persona storage (Phase 4)
  persona-generator.ts    — LLM persona generation (Phase 4)
test/                     — Unit + integration tests (bun:test)
e2e/                      — Playwright browser tests
dist/                     — Vite build output (gitignored)
```

## Key Design Decisions

- **Single-file origin:** `reference.ts` is the Phase 1 monolith. The `src/` structure is the proper decomposition — but the reference defines the behavioral spec.
- **Vue 3 SFC + Vite:** Frontend uses `.vue` single-file components with `<script setup>`. Vite dev server provides HMR and proxies `/api/*` to the Bun backend. Production build outputs to `dist/`.
- **Tailwind CSS v4:** Built via `@tailwindcss/vite` plugin. Dark fantasy palette uses Tailwind defaults (slate/violet/amber). Custom fonts defined via `@theme` in `style.css`.
- **Streaming:** Ollama responses stream as NDJSON. The server proxies the raw stream to the browser. The Vue app parses line-by-line.
- **Session data lives at** `~/.shardloop/<session-id>/` with `session.json`, `history.jsonl`, and (later) `shards.sqlite`, `personas.sqlite`, `vectors.chromadb/`.
- **Dev mode:** Vite on `:5173` (frontend HMR) + Bun on `:3000` (API). Vite proxies `/api/*` to Bun.
- **Production mode:** `vite build` → `dist/` → Bun serves static files + API on `:3000`.
- **ChromaDB fallback:** If ChromaDB causes bundling issues with `bun build --compile`, fall back to SQLite + manual cosine similarity (see SPEC.md §8.3).
- **VueUse composables:** Prefer VueUse composables over manual DOM/reactive patterns when they genuinely simplify code (e.g., `useTextareaAutosize`, `useDateFormat`). Don't force VueUse on imperative patterns (fetch calls, streaming) or trivial one-liners where it adds complexity without benefit. When working on Vue frontend code, use the `vueuse-functions` skill together with Context7 (`/websites/vueuse`) to look up the right composable and its API before implementing.
- **Build artifact cleanup:** Always `rm -rf dist` after `vite build` verification — leftover `dist/` breaks the server test that checks the "no dist" fallback HTML.

## UI Design

Dark fantasy aesthetic using Tailwind defaults: `slate-950`/`zinc-900` backgrounds, `violet-500` accent, `slate-100` text. Fonts: Cinzel (headers/`font-display`), Crimson Pro (prose/`font-prose`), JetBrains Mono (UI/`font-mono`) — self-hosted via `@fontsource` packages. See `reference.ts` for the original design reference.

## Evaluation

`EVAL.md` defines a 5-dimension evaluation framework (Entity Consistency, Persona Fidelity, Temporal Coherence, Memory Retrieval Quality, Narrative Quality) with ablation testing across feature configurations. Based on ConStory-Bench taxonomy.
