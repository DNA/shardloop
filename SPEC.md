# ShardLoop — Technical Specification

## An Agentic Memory-Augmented Harness for Immersive Roleplay

**Version:** 0.1.0-MVP
**Author:** Leonardo + Claude
**Date:** April 2026

---

## 1. Project Overview

### 1.1 What Is ShardLoop?

ShardLoop is a locally-hosted interactive fiction engine that solves the core problem of AI storytelling: **memory loss**. Current LLM chatbots lose context as conversations grow, causing characters to forget events, break personality consistency, and lose narrative coherence.

ShardLoop addresses this through a multi-layered agentic memory pipeline that combines vector-based semantic retrieval, structured entity extraction, and dynamic persona conditioning — all running 100% locally on consumer hardware.

### 1.2 Design Philosophy

- **Single-file executable**: Ship as one Bun binary, zero runtime dependencies besides Ollama
- **Incremental complexity**: Each phase adds a memory layer without breaking the previous one
- **Local-first**: All data stays on the user's machine. No cloud APIs, no telemetry
- **Developer-friendly**: Clean code, clear abstractions, easy to hack on

### 1.3 Target Environment

- **Runtime**: Bun (latest stable)
- **LLM Backend**: Ollama (localhost)
- **Hardware Reference**: Apple M3 Max, 64GB RAM (can run 70B models quantized)
- **OS**: macOS primary, Linux/Windows via Bun compatibility

---

## 2. Architecture

### 2.1 High-Level System Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                       Browser (Vue 3 via CDN)               │
│  ┌──────────┐  ┌──────────────┐  ┌────────────────────┐    │
│  │ Chat UI  │  │ Shard Viewer │  │ Persona Inspector  │    │
│  └────┬─────┘  └──────┬───────┘  └────────┬───────────┘    │
│       └───────────────┼────────────────────┘                │
│                       │ HTTP / SSE                          │
├───────────────────────┼─────────────────────────────────────┤
│                   Bun HTTP Server                           │
│  ┌────────────────────┼──────────────────────────────────┐  │
│  │              Orchestrator (The Loop)                   │  │
│  │                                                       │  │
│  │  1. Receive player input                              │  │
│  │  2. Query VectorStore for relevant memories           │  │
│  │  3. Query ShardStore for entity context               │  │
│  │  4. Query PersonaStore for active NPC profiles        │  │
│  │  5. Assemble context window (system + memories +      │  │
│  │     shards + persona + recent history + user input)   │  │
│  │  6. Call Ollama → stream response to client           │  │
│  │  7. Post-turn: extract entities (async LLM call)      │  │
│  │  8. Post-turn: embed & index turn in VectorStore      │  │
│  │  9. Post-turn: detect new NPCs → generate persona     │  │
│  │                                                       │  │
│  └──────┬──────────┬──────────────┬──────────────────────┘  │
│         │          │              │                          │
│  ┌──────┴───┐ ┌────┴─────┐ ┌─────┴──────┐                  │
│  │ Vector   │ │  Shard   │ │  Persona   │                  │
│  │ Store    │ │  Store   │ │  Store     │                  │
│  │(ChromaDB)│ │ (SQLite) │ │ (SQLite)   │                  │
│  └──────┬───┘ └────┬─────┘ └─────┬──────┘                  │
│         │          │              │                          │
│         └──────────┴──────────────┘                          │
│                    │                                         │
│            ┌───────┴────────┐                                │
│            │  Ollama API    │                                │
│            │  (localhost)   │                                │
│            └────────────────┘                                │
├─────────────────────────────────────────────────────────────┤
│                    Data Directory                            │
│          ~/.shardloop/<session-id>/                          │
│          ├── session.json        (metadata)                  │
│          ├── history.jsonl       (full turn log)             │
│          ├── shards.sqlite       (entities)                  │
│          ├── personas.sqlite     (NPC profiles)              │
│          └── vectors.chromadb/   (embeddings)                │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow Per Turn

```
Player types "I confront the merchant about the stolen ring"
  │
  ├─① VectorStore.query("confront merchant stolen ring") → top 5 similar turns
  │    Returns: [Turn 12: "merchant offered a suspicious deal", Turn 8: "found ring missing", ...]
  │
  ├─② ShardStore.getRelevant(["merchant", "ring"]) → entity shards
  │    Returns: {merchant: {name: "Varren", disposition: "nervous"}, ring: {type: "artifact", origin: "elvish"}}
  │
  ├─③ PersonaStore.get("Varren") → NPC persona
  │    Returns: {archetype: "cowardly_schemer", speech: "rambling_nervous", flaw: "greed", drive: "self-preservation"}
  │
  ├─④ Assemble context:
  │    [system_prompt]
  │    [RELEVANT MEMORIES: ...vector results...]
  │    [WORLD STATE: ...entity shards...]
  │    [ACTIVE NPC - Varren: ...persona profile...]
  │    [RECENT HISTORY: ...last N turns...]
  │    [USER: "I confront the merchant about the stolen ring"]
  │
  ├─⑤ Ollama.chat(assembled_context) → streamed response
  │    "Varren's hands tremble as you slam the ring's empty case on his counter..."
  │
  └─⑥ Post-turn pipeline (async, non-blocking):
       ├─ VectorStore.embed(turn_text) → index this turn
       ├─ ShardExtractor.extract(turn_text) → update/create entity shards
       └─ PersonaDetector.scan(turn_text) → detect new NPCs, generate profiles
```

---

## 3. Implementation Phases

### Phase 1 — "Hello Dungeon" (Foundation)

**Goal**: Basic chat loop with streaming, system prompt management, and session persistence.

**Files to create:**
```
shardloop.ts          — Entry point, CLI arg parsing, server bootstrap
src/
  server.ts           — Bun HTTP server, route definitions
  ollama.ts           — Ollama API client (chat, embeddings, model listing)
  session.ts          — Session management (create, load, save, list)
  html.ts             — HTML template generation (Vue 3 UI)
  types.ts            — Shared TypeScript interfaces
```

**Features:**
- Bun HTTP server serving Vue 3 SPA (inline, no build step)
- Vue 3 loaded from CDN (`https://unpkg.com/vue@3/dist/vue.global.prod.js`)
- Streaming proxy to Ollama `/api/chat` via Server-Sent Events
- CLI flags: `--model`, `--port`, `--ollama`, `--help`
- Session persistence: full turn history saved to `~/.shardloop/<session-id>/history.jsonl`
- Session management UI: new session, list sessions, load session
- Editable system prompt via settings modal
- Health check endpoint: `GET /api/health` (verifies Ollama connection, lists models)

**API Routes:**
```
GET  /                  → Serve Vue SPA
POST /api/chat          → Proxy to Ollama with streaming (NDJSON)
GET  /api/health        → Ollama status + model list
POST /api/sessions      → Create new session
GET  /api/sessions      → List all sessions
GET  /api/sessions/:id  → Load session history
```

**UI Components (Vue 3, single-file inline):**
- Chat message list with auto-scroll
- User input textarea with Enter-to-send, Shift+Enter for newline
- Streaming response display with cursor animation
- Settings modal (system prompt, model selection)
- Session selector dropdown
- Empty state with onboarding hint

**System Prompt (default):**
```
You are a master storyteller and game master for an immersive
interactive fiction experience. [See full prompt in section 6.1]
```

**Session Data Structure:**
```typescript
interface Session {
  id: string;              // UUID v4
  name: string;            // User-given or auto-generated
  model: string;           // Ollama model used
  systemPrompt: string;    // Active system prompt
  createdAt: string;       // ISO timestamp
  updatedAt: string;       // ISO timestamp
}

interface Turn {
  id: number;              // Sequential turn number
  role: "user" | "assistant";
  content: string;
  timestamp: string;       // ISO timestamp
  model: string;           // Model that generated (for assistant turns)
  tokenCount?: number;     // Approximate token count
}
```

---

### Phase 2 — "The Rememberer" (Vector Memory)

**Goal**: Add semantic memory via vector embeddings. Past turns are embedded and retrieved by similarity when composing context for new turns.

**New/modified files:**
```
src/
  vector-store.ts      — ChromaDB client wrapper
  embeddings.ts        — Ollama embedding API wrapper
  context-builder.ts   — Assembles the full context window from all sources
```

**Dependencies:**
```bash
bun add chromadb chromadb-default-embed
```

**How It Works:**
1. After each turn (both user and assistant), the turn text is sent to Ollama's embedding endpoint (model: `nomic-embed-text` or configurable)
2. The resulting vector is stored in ChromaDB with metadata: `{turn_id, role, session_id, timestamp}`
3. Before generating each new response, the context builder queries ChromaDB for the top-K most similar turns to the current user input
4. Retrieved turns are injected into the context window under a `[RECALLED MEMORIES]` section, positioned after the system prompt but before recent history

**Vector Store Interface:**
```typescript
interface VectorStore {
  initialize(sessionId: string): Promise<void>;
  addTurn(turn: Turn, embedding: number[]): Promise<void>;
  queryRelevant(query: string, topK?: number): Promise<RetrievedMemory[]>;
  getStats(): Promise<{ totalTurns: number; dimensions: number }>;
}

interface RetrievedMemory {
  turn: Turn;
  similarity: number;    // Cosine similarity score 0-1
  distance: number;      // ChromaDB distance
}
```

**Context Assembly Order:**
```
1. System Prompt                    [fixed, always present]
2. [RECALLED MEMORIES]              [vector search results, 3-5 turns]
3. [RECENT HISTORY]                 [last N raw turns that fit in budget]
4. Current user message             [always last]
```

**Token Budget Management:**
```typescript
interface ContextBudget {
  maxTokens: number;          // Total context window (e.g. 8192)
  systemPromptTokens: number; // Reserved for system prompt
  memoryTokens: number;       // Budget for recalled memories
  recentHistoryTokens: number;// Budget for recent turns
  responseTokens: number;     // Reserved for model response
}
```

Token estimation: approximate as `text.length / 4` for English text. Not exact but sufficient for budget management.

**Configuration:**
```typescript
interface MemoryConfig {
  embeddingModel: string;     // Default: "nomic-embed-text"
  topK: number;               // Default: 5
  similarityThreshold: number;// Default: 0.3 (minimum cosine similarity)
  maxContextTokens: number;   // Default: 8192
  recentTurnCount: number;    // Default: 10 (raw recent turns to keep)
}
```

**UI Additions:**
- Memory indicator showing number of indexed turns
- Optional "memory debug" toggle that shows which recalled memories were used for each response (displayed as collapsible section below assistant message)

---

### Phase 3 — "ShardWeaver Local" (Entity Extraction)

**Goal**: After each turn, use a secondary LLM call to extract structured entities (characters, locations, items, factions) and maintain a living knowledge base.

**New/modified files:**
```
src/
  shard-store.ts       — SQLite-backed entity store
  shard-extractor.ts   — LLM-based entity extraction pipeline
  shard-types.ts       — Entity type definitions
```

**Dependencies:**
```bash
bun add bun:sqlite  # Bun has built-in SQLite
```

**Entity Types (Shards):**
```typescript
type ShardType = "character" | "location" | "item" | "faction" | "event" | "lore";

interface Shard {
  id: string;                // UUID
  type: ShardType;
  name: string;              // Entity name
  aliases: string[];         // Alternative names/references
  description: string;       // Current known description
  attributes: Record<string, string>; // Type-specific attributes
  relationships: Relationship[];
  firstSeenTurn: number;
  lastUpdatedTurn: number;
  mentions: number;          // Reference count
  sessionId: string;
}

interface Relationship {
  targetShardId: string;
  targetName: string;
  type: string;              // "ally_of", "located_in", "carries", "member_of", etc.
  description: string;
}

// Type-specific attribute examples:
// character: { disposition, role, appearance, status }
// location:  { climate, danger_level, notable_features }
// item:      { item_type, magical_properties, current_holder }
// faction:   { alignment, leader, territory, goals }
```

**Extraction Pipeline:**

After each assistant turn completes, fire an async extraction call:

```typescript
async function extractShards(turnText: string, existingShards: Shard[]): Promise<ShardUpdate[]> {
  const prompt = buildExtractionPrompt(turnText, existingShards);
  const response = await ollama.chat({
    model: config.model,  // Same model as main generation
    messages: [{ role: "user", content: prompt }],
    format: "json",
    stream: false,
  });
  return parseShardUpdates(response);
}
```

**Extraction Prompt Template (injected as system prompt for extraction call):**
```
You are an entity extraction system for an interactive fiction engine.

Given the following story text, extract or update information about:
- Characters (name, disposition, appearance, role, status)
- Locations (name, description, notable features)
- Items (name, type, properties, current holder)
- Factions (name, alignment, leader, goals)
- Events (name, description, participants)
- Lore (name, category, details)

Current known entities:
{JSON of existing shards, summarized}

New story text:
"""
{turn text}
"""

Respond ONLY with a JSON object, no markdown, no preamble:
{
  "updates": [
    {
      "action": "create" | "update",
      "type": "character" | "location" | "item" | "faction" | "event" | "lore",
      "name": "...",
      "aliases": ["..."],
      "description": "...",
      "attributes": { ... },
      "relationships": [
        { "target": "name", "type": "relationship_type", "description": "..." }
      ]
    }
  ]
}

Rules:
- Only extract what is EXPLICITLY stated or strongly implied in the text
- Do NOT invent information not present in the text
- For updates, only include fields that changed
- Use consistent naming (match existing shard names when referring to known entities)
```

**SQLite Schema:**
```sql
CREATE TABLE shards (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  aliases TEXT DEFAULT '[]',         -- JSON array
  description TEXT DEFAULT '',
  attributes TEXT DEFAULT '{}',      -- JSON object
  first_seen_turn INTEGER,
  last_updated_turn INTEGER,
  mentions INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE shard_relationships (
  id TEXT PRIMARY KEY,
  source_shard_id TEXT NOT NULL,
  target_shard_id TEXT,              -- Nullable (target may not be a shard yet)
  target_name TEXT NOT NULL,
  type TEXT NOT NULL,
  description TEXT DEFAULT '',
  FOREIGN KEY (source_shard_id) REFERENCES shards(id)
);

CREATE INDEX idx_shards_session ON shards(session_id);
CREATE INDEX idx_shards_type ON shards(type);
CREATE INDEX idx_shards_name ON shards(name);
```

**Context Injection:**
Shards are injected into the context window as a structured world state section:

```
[WORLD STATE]
Characters:
- Varren (merchant): nervous disposition, known for shady deals. Carries: skeleton key. Ally of: Thieves Guild.
- Elara (ranger): stoic, injured left arm. Currently at: Thornwood Forest.

Locations:
- The Brass Lantern (tavern): smoky, dimly lit. Notable: secret basement entrance.

Items:
- Ring of Whispers (artifact): elvish origin, allows hearing thoughts. Last seen: stolen from player.

Factions:
- Thieves Guild: chaotic neutral, led by "The Whisper". Goal: control the docks.
```

**Updated Context Assembly Order:**
```
1. System Prompt                    [fixed]
2. [WORLD STATE]                    [from ShardStore, relevant entities]
3. [RECALLED MEMORIES]              [from VectorStore, similar turns]
4. [RECENT HISTORY]                 [last N raw turns]
5. Current user message
```

**UI Additions:**
- Shard viewer panel (sidebar or modal): browse all extracted entities by type
- Click a shard to see full details, relationships, and edit fields
- Shard count indicator in header
- Visual indicator when extraction is in progress (small spinner)

---

### Phase 4 — "PersonaCore" (Dynamic NPC Personas)

**Goal**: Automatically generate rich personality profiles for NPCs when they first appear, ensuring consistent character behavior and distinct voices throughout the story.

**New/modified files:**
```
src/
  persona-store.ts     — SQLite-backed persona storage
  persona-generator.ts — LLM-based persona generation
  persona-types.ts     — Persona type definitions
```

**Persona Structure:**
```typescript
interface Persona {
  id: string;                 // UUID
  shardId: string;            // Links to character shard
  name: string;
  sessionId: string;

  // Core personality (generated once, mostly stable)
  archetype: string;          // "reluctant_hero", "cowardly_schemer", "wise_fool", etc.
  drive: string;              // Primary motivation
  flaw: string;               // Character weakness
  fear: string;               // What they avoid
  secret: string;             // Hidden truth about them

  // Voice & behavior (generated once)
  speechStyle: string;        // "clipped_military", "rambling_nervous", "formal_archaic", etc.
  speechPatterns: string[];   // Specific verbal tics or phrases
  emotionalRange: string;     // How they express/suppress emotion
  mannerisms: string[];       // Physical/behavioral habits

  // Dynamic state (updated as story progresses)
  currentMood: string;
  trustLevel: number;         // -100 to 100 (toward player)
  knownFacts: string[];       // What this NPC knows
  recentActions: string[];    // Last 3-5 actions taken

  // Metadata
  generatedAtTurn: number;
  lastUpdatedTurn: number;
}
```

**Generation Trigger:**
When the ShardExtractor (Phase 3) creates a new character shard, the PersonaGenerator fires:

```typescript
async function generatePersona(characterShard: Shard, storyContext: string): Promise<Persona> {
  const prompt = buildPersonaPrompt(characterShard, storyContext);
  const response = await ollama.chat({
    model: config.model,
    messages: [{ role: "user", content: prompt }],
    format: "json",
    stream: false,
  });
  return parsePersona(response);
}
```

**Generation Prompt Template:**
```
You are a character designer for an interactive fiction engine.

A new character has appeared in the story. Based on their introduction and context, generate a rich, multi-dimensional personality profile.

Character introduction context:
"""
{relevant story text where character first appears}
"""

Character basic info (from entity extraction):
{JSON of character shard}

Generate a personality profile. Aim for CONTRAST and DEPTH — avoid flat archetypes.
A "tough warrior" should have an unexpected soft side. A "wise mentor" should have a
serious flaw. Make them feel like real people with contradictions.

Respond ONLY with a JSON object:
{
  "archetype": "short_label_with_underscore",
  "drive": "Their primary motivation in 1-2 sentences",
  "flaw": "Their critical weakness",
  "fear": "What they deeply fear",
  "secret": "Something hidden about them that could emerge in the story",
  "speechStyle": "short_label_with_underscore",
  "speechPatterns": ["specific phrase or verbal tic", "another one", ...],
  "emotionalRange": "How they handle emotions in 1-2 sentences",
  "mannerisms": ["physical habit", "behavioral quirk", ...],
  "currentMood": "initial mood based on introduction",
  "trustLevel": <number -100 to 100>
}
```

**Context Injection:**
When an NPC is part of the current scene, their persona is injected:

```
[ACTIVE NPC — Varren]
Archetype: cowardly schemer
Drive: Self-preservation above all else; will betray anyone to save his skin
Flaw: Crippling greed that overrides his survival instincts
Speech: Rambling and nervous. Verbal tics: "you see...", "not that I would know..."
Mannerisms: Constantly fidgets with coin purse, avoids eye contact when lying
Current mood: Terrified
Trust toward player: -30 (suspicious)

IMPORTANT: Varren MUST stay consistent with this profile. He speaks in rambling,
nervous sentences. He does NOT suddenly become brave or eloquent.
```

**Updated Final Context Assembly Order:**
```
1. System Prompt                    [fixed]
2. [WORLD STATE]                    [from ShardStore]
3. [ACTIVE NPC — Name]             [from PersonaStore, current scene NPCs]
4. [RECALLED MEMORIES]              [from VectorStore]
5. [RECENT HISTORY]                 [last N raw turns]
6. Current user message
```

**UI Additions:**
- Persona inspector panel: view all generated NPC profiles
- NPC portrait placeholder (emoji or generated initial)
- Trust/mood indicators per NPC
- Ability to manually edit persona fields
- "Regenerate persona" button if the user doesn't like what was generated

---

## 4. File Structure (Final)

```
shardloop/
├── shardloop.ts                 — Entry point, CLI parsing, server bootstrap
├── src/
│   ├── types.ts                 — Shared TypeScript interfaces & types
│   ├── config.ts                — Configuration management & defaults
│   ├── server.ts                — Bun HTTP server & route definitions
│   ├── ollama.ts                — Ollama API client (chat, embed, models)
│   ├── session.ts               — Session CRUD & persistence
│   ├── vector-store.ts          — ChromaDB wrapper (Phase 2)
│   ├── embeddings.ts            — Embedding generation via Ollama (Phase 2)
│   ├── context-builder.ts       — Context window assembly logic (Phase 2+)
│   ├── shard-store.ts           — SQLite entity store (Phase 3)
│   ├── shard-extractor.ts       — LLM entity extraction pipeline (Phase 3)
│   ├── persona-store.ts         — SQLite persona storage (Phase 4)
│   ├── persona-generator.ts     — LLM persona generation (Phase 4)
│   └── html.ts                  — Inline HTML/Vue template generation
├── README.md
├── package.json
└── tsconfig.json
```

---

## 5. Configuration

### 5.1 CLI Flags

| Flag | Short | Default | Description |
|------|-------|---------|-------------|
| `--model` | `-m` | `dolphin-mistral` | Ollama model for generation |
| `--embed-model` | `-e` | `nomic-embed-text` | Ollama model for embeddings |
| `--port` | `-p` | `3000` | HTTP server port |
| `--ollama` | | `http://localhost:11434` | Ollama API base URL |
| `--data-dir` | `-d` | `~/.shardloop` | Data storage directory |
| `--context-size` | `-c` | `8192` | Max context window tokens |
| `--top-k` | `-k` | `5` | Number of memories to retrieve |
| `--no-memory` | | `false` | Disable vector memory (Phase 2) |
| `--no-shards` | | `false` | Disable entity extraction (Phase 3) |
| `--no-personas` | | `false` | Disable persona generation (Phase 4) |
| `--debug` | | `false` | Show debug info in UI |
| `--help` | `-h` | | Show help |

### 5.2 Environment Variables

All CLI flags can also be set via env vars with `SHARDLOOP_` prefix:
```bash
SHARDLOOP_MODEL=dolphin-llama3:70b
SHARDLOOP_PORT=8080
SHARDLOOP_OLLAMA=http://localhost:11434
SHARDLOOP_DATA_DIR=~/.shardloop
```

---

## 6. Prompts

### 6.1 Default Storyteller System Prompt

```
You are a master storyteller and game master for an immersive interactive fiction experience.

Your role:
- Create vivid, atmospheric prose that draws the player into the world
- Respond to player actions with consequences that feel natural and earned
- Maintain consistent characters with distinct personalities and motivations
- Track and reference earlier events, locations, and details in the story
- Balance descriptive narrative with opportunities for player agency
- Use sensory details — sounds, smells, textures — to make scenes come alive
- Never break character or reference being an AI
- Never narrate the player's emotions or internal thoughts — only describe what they observe and experience externally

Write in second person present tense ("You step into the tavern...").
Keep responses between 2-4 paragraphs unless the scene demands more.
Always end with a situation that invites player action.

When WORLD STATE information is provided, use it to maintain consistency.
When ACTIVE NPC profiles are provided, strictly follow their personality, speech style, and behavioral patterns.
When RECALLED MEMORIES are provided, weave relevant past events naturally into the narrative.
```

### 6.2 Entity Extraction Prompt

See Section 3 (Phase 3) for the full extraction prompt template.

### 6.3 Persona Generation Prompt

See Section 3 (Phase 4) for the full persona generation prompt template.

---

## 7. UI Design Specifications

### 7.1 Visual Identity

- **Theme**: Dark fantasy/arcane aesthetic without being cheesy
- **Color palette**:
  - Background: deep blue-black (`#0a0a0f` → `#12121a`)
  - Accent: muted purple (`#8b5cf6`)
  - Text: warm light (`#e8e4f0`)
  - Secondary text: muted lavender (`#8a8499`)
- **Typography**:
  - Headers/Logo: `Cinzel` (serif, fantasy feel)
  - Body/Prose: `Crimson Pro` (readable serif for long text)
  - UI/Code/Labels: `JetBrains Mono` (monospace)
- **All fonts loaded from Google Fonts CDN**

### 7.2 Layout

```
┌──────────────────────────────────────────┐
│ Header: Logo | Model Badge | Settings ⚙ │
├──────────────────────────────────────────┤
│                                          │
│  Chat messages area (scrollable)         │
│                                          │
│  [user message - right aligned]          │
│  [assistant message - left aligned]      │
│  [user message - right aligned]          │
│  [assistant streaming... ▊]              │
│                                          │
├──────────────────────────────────────────┤
│ Input: [textarea          ] [Send ➤]     │
│ Enter to send · Shift+Enter for newline  │
└──────────────────────────────────────────┘
```

### 7.3 Phase-Specific UI Additions

**Phase 2** — Add to header: `🧠 42 memories` counter. Optional debug panel below assistant messages showing retrieved memories with similarity scores.

**Phase 3** — Add sidebar or modal: Shard Viewer. Tabbed by entity type (Characters, Locations, Items, Factions). Each shard shows name, description, relationships. Inline editing supported.

**Phase 4** — Add to Shard Viewer: when viewing a character shard, show their PersonaCore profile with archetype, traits, speech style, trust meter, and mood indicator. Allow regeneration.

### 7.4 Frontend Framework

- **Vue 3** loaded via CDN (no build step, no node_modules)
- All HTML/CSS/JS inline in a single template string served by the Bun server
- Components organized via Vue 3 Composition API (`setup()`)
- No component library — hand-styled with CSS custom properties

---

## 8. Technical Constraints & Notes

### 8.1 Bun-Specific

- Use `Bun.serve()` for the HTTP server
- Use `bun:sqlite` for SQLite (built into Bun, no external dependency)
- Use `Bun.file()` and `Bun.write()` for file I/O
- Target `bun build --compile` for single-executable output
- All node_modules should be bundleable (no native addons that break compilation)

### 8.2 Ollama API

- **Chat**: `POST /api/chat` — supports streaming via NDJSON
- **Embeddings**: `POST /api/embed` — returns vector array
- **Model list**: `GET /api/tags` — lists available models
- **Model info**: `POST /api/show` — model details and parameters

### 8.3 ChromaDB

- Run in-process if possible (via JS client with local persistence)
- If in-process isn't feasible with Bun, fall back to HTTP client connecting to a local ChromaDB server
- Alternative: if ChromaDB causes bundling issues, implement a simple vector store using SQLite + manual cosine similarity calculation (trade query speed for zero dependencies)

### 8.4 Token Estimation

Use the rough heuristic of `text.length / 4` for token count estimation. This is accurate enough for context budget management. If more precision is needed later, integrate a proper tokenizer.

---

## 9. Testing Strategy

### 9.1 Manual Testing Scenarios

**Phase 1:**
- Start server, verify UI loads
- Send message, verify streaming response
- Change model in settings, verify next response uses new model
- Create new session, verify old session can be reloaded

**Phase 2:**
- Play 20+ turns, verify memories are being indexed
- Reference an event from 15+ turns ago, verify the model recalls it
- Enable debug mode, verify similar memories are shown with scores

**Phase 3:**
- Introduce a named NPC, verify a shard is created
- Mention a location, verify a location shard appears
- Give an NPC an item, verify relationship is tracked
- Open Shard Viewer, verify all entities are listed

**Phase 4:**
- Introduce a new NPC, verify persona is auto-generated
- Interact with NPC multiple times, verify voice consistency
- Check persona inspector for generated profile details
- Regenerate persona, verify new profile is different

---

## 10. Implementation Order

For Claude Code: implement in this exact order. Each phase should be fully working and testable before starting the next.

1. **Phase 1**: Start with `shardloop.ts`, `src/types.ts`, `src/server.ts`, `src/ollama.ts`, `src/session.ts`, `src/html.ts`. Get the basic chat working with streaming.

2. **Phase 2**: Add `src/vector-store.ts`, `src/embeddings.ts`, `src/context-builder.ts`. Wire into the existing chat flow. Verify memories are retrieved.

3. **Phase 3**: Add `src/shard-store.ts`, `src/shard-extractor.ts`. Wire extraction after each turn. Add Shard Viewer to UI.

4. **Phase 4**: Add `src/persona-store.ts`, `src/persona-generator.ts`. Wire persona generation to new character detection. Add Persona Inspector to UI.

Each phase MUST maintain backward compatibility — toggling a feature off (via CLI flags) should gracefully skip that layer without errors.

---

*End of specification. Let's build this thing.* 🔮
