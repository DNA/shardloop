# ShardLoop

**A locally-hosted interactive fiction engine with multi-layered agentic memory.**

ShardLoop solves the core problem of AI storytelling: memory loss. As conversations grow, LLMs forget events, break character, and lose narrative coherence. ShardLoop addresses this through vector retrieval, entity extraction, and dynamic NPC persona generation — all running 100% locally via Ollama.

> Phase 1: "Hello Dungeon" — The foundation loop is live.

## Quick Start

### Prerequisites

- [Bun](https://bun.sh) (runtime)
- [Ollama](https://ollama.ai) running locally with a model pulled
- [mise](https://mise.jdx.dev) (task runner, optional but recommended)

### One-Line Bootstrap

```bash
bash setup.sh
```

This installs Homebrew (if needed), mise, Bun, Ollama, and pulls the default model.

### Manual Setup

```bash
mise install              # install Bun + Ollama from .mise.toml
mise run ollama:pull      # pull the default model (gemma4:26b)
```

### Run

```bash
# Development (API + UI with HMR, all in parallel)
mise run dev:all

# Or start services individually
mise run dev              # Bun API server on :3000
mise run dev:ui           # Vite frontend on :5173 (HMR, proxies /api to :3000)

# With custom options
mise run dev:opts -- --model gemma4:26b --port 8080
```

Open http://localhost:5173 (dev) or http://localhost:3000 (production) and start your story.

### Build

```bash
mise run build:ui         # build frontend to dist/
mise run build            # build frontend + compile to single executable
./shardloop --model gemma4:26b
```

## CLI Options

| Flag | Default | Description |
|------|---------|-------------|
| `-m, --model` | `gemma4:26b` | Ollama model name |
| `-p, --port` | `3000` | Server port |
| `--ollama` | `http://localhost:11434` | Ollama API URL |
| `-h, --help` | — | Show help |

## Tech Stack

- **Runtime:** [Bun](https://bun.sh)
- **Language:** TypeScript 6 (strict), with TS7 native preview as canary
- **LLM Backend:** [Ollama](https://ollama.ai) (localhost)
- **Frontend:** Vue 3 SFC + Vite + Tailwind CSS v4 + VueUse
- **Testing:** `bun:test` (unit/integration) + Playwright (E2E)
- **Target:** Single-file executable via `bun build --compile`

## Architecture

ShardLoop is built in four incremental phases. Each phase adds a memory layer without breaking the previous ones. Phases are toggleable via CLI flags (`--no-memory`, `--no-shards`, `--no-personas`).

```
┌──────────────────────────────────────────────┐
│              Browser (Vue 3 SFC)             │
│   Chat UI · Session Selector · Settings      │
├──────────────────────────────────────────────┤
│           Vite Dev Server (:5173)            │
│         proxies /api/* to Bun (:3000)        │
├──────────────────────────────────────────────┤
│              Bun HTTP Server                 │
│     GET /          → Serve UI (dist/)        │
│     POST /api/chat → Stream from Ollama      │
│     GET /api/health → Health check           │
│     */api/sessions → Session CRUD            │
│     GET /api/models → List Ollama models     │
├──────────────────────────────────────────────┤
│          Ollama (localhost:11434)             │
└──────────────────────────────────────────────┘
```

### Context Assembly Order (final vision)

```
1. System Prompt         [fixed]
2. [WORLD STATE]         [Phase 3 — entity shards]
3. [ACTIVE NPC — Name]   [Phase 4 — persona profiles]
4. [RECALLED MEMORIES]   [Phase 2 — vector retrieval]
5. [RECENT HISTORY]      [last N raw turns]
6. Current user message
```

## Roadmap

### Phase 1 ✅ — "Hello Dungeon"
Basic chat loop with NDJSON streaming, system prompt, Vue 3 SFC UI with dark fantasy aesthetic. Session persistence to `~/.shardloop/<session-id>/`. Model switcher, response metadata, message regeneration.

### Phase 2 — "The Rememberer"
- Embed each turn via Ollama (`nomic-embed-text`)
- Index in ChromaDB (or SQLite fallback with cosine similarity)
- Semantic retrieval of top-K relevant past turns
- Inject as `[RECALLED MEMORIES]` in context

### Phase 3 — "ShardWeaver Local"
- Post-turn async LLM call extracts entities (characters, locations, items, factions, events, lore)
- Structured storage in SQLite
- Inject as `[WORLD STATE]` in context

### Phase 4 — "PersonaCore"
- Auto-generate NPC personality profiles when new character shards appear
- Profiles: archetype, drive, flaw, speech style, trust level
- Inject as `[ACTIVE NPC — Name]` in context

## Testing

```bash
mise run test             # unit + integration (bun:test)
mise run test:watch       # watch mode
mise run test:e2e         # Playwright browser tests
mise run test:all         # everything
mise run typecheck        # TypeScript 6
mise run typecheck:canary # TypeScript 7 native preview
```

## Evaluation Framework

ShardLoop includes a narrative consistency evaluation framework based on the ConStory-Bench taxonomy. It measures five dimensions across ablation configurations:

- **Entity Consistency** — do facts about characters/places stay stable?
- **Persona Fidelity** — do NPCs maintain voice and personality?
- **Temporal Coherence** — does the timeline make sense?
- **Memory Retrieval Quality** — are the right memories surfaced?
- **Narrative Quality** — is the prose engaging and non-repetitive?

```bash
mise run eval:run -- --scenario merchants_ring
mise run eval:run:all
mise run eval:ablation -- --scenario merchants_ring
mise run eval:report -- --file results.json
```

Four bundled scenarios: `merchants-ring`, `forgotten-promise`, `cowards-stand`, `three-day-journey`.

See [EVAL.md](EVAL.md) for the full methodology and [SPEC.md](SPEC.md) for the technical specification.

## Project Structure

```
shardloop.ts              — Entry point, CLI parsing, server bootstrap
vite.config.ts            — Vite: Vue + Tailwind plugins, API proxy
playwright.config.ts      — E2E test configuration
src/
  server.ts               — Bun HTTP server & API routes
  ollama.ts               — Ollama API client (chat, models)
  session.ts              — Session CRUD & JSONL persistence
  config.ts               — Runtime configuration
  types.ts                — Shared TypeScript interfaces
  defaults.ts             — Constants (default model, system prompt)
  ui/                     — Frontend (Vite + Vue 3 SFC)
    App.vue               — Root component
    components/           — ChatView, InputBar, SessionSelector,
                            SettingsModal, ChatMessage, EmptyState
    style.css             — Tailwind + @theme (dark fantasy palette)
test/                     — Unit + integration tests
e2e/                      — Playwright browser tests
eval/                     — Evaluation framework
  scenarios/              — YAML scenario definitions
  judges/                 — Automated judge implementations
reference.ts              — Phase 1 behavioral reference (monolith)
```

## License

MIT
