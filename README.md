# 🔮 ShardLoop

**An agentic memory-augmented harness for immersive roleplay.**

> Phase 1: "Hello Dungeon" — The foundation loop.

## Quick Start

### Prerequisites

- [Bun](https://bun.sh) installed (`curl -fsSL https://bun.sh/install | bash`)
- [Ollama](https://ollama.ai) running locally with a model pulled

### Run

```bash
# Pull a model first (if you haven't)
ollama pull dolphin-mistral

# Start ShardLoop
bun shardloop.ts

# Or with options
bun shardloop.ts --model dolphin-llama3:70b --port 8080
```

Open http://localhost:3000 and start your story!

### CLI Options

| Flag | Default | Description |
|------|---------|-------------|
| `-m, --model` | `dolphin-mistral` | Ollama model name |
| `-p, --port` | `3000` | Server port |
| `--ollama` | `http://localhost:11434` | Ollama API URL |
| `-h, --help` | — | Show help |

### Build Single Executable

```bash
bun build --compile shardloop.ts --outfile shardloop
./shardloop --model dolphin-mistral
```

## Architecture

```
┌──────────────────────────────────────────────┐
│                  Browser UI                   │
│            (Vue 3 via CDN, inline)            │
├──────────────────────────────────────────────┤
│               Bun HTTP Server                 │
│         GET /          → Serve UI             │
│         POST /api/chat → Proxy to Ollama      │
│         GET /api/health → Health check        │
├──────────────────────────────────────────────┤
│             Ollama (localhost)                 │
│           dolphin-mistral / 70b               │
└──────────────────────────────────────────────┘
```

## Roadmap

### Phase 1 ✅ — "Hello Dungeon"
Basic chat loop with streaming, system prompt, Vue UI.

### Phase 2 — "The Rememberer"
- ChromaDB integration for vector memory
- Each turn embedded and indexed
- Semantic retrieval of relevant past turns
- Context assembly with retrieved memories

### Phase 3 — "ShardWeaver Local"
- Entity extraction after each turn (characters, locations, items)
- Structured knowledge base (JSON/SQLite)
- Automatic shard creation and updates
- Dual LLM calls: extract → generate

### Phase 4 — "PersonaCore"
- Auto-generated NPC personality profiles
- Trait combination system (archetype + drives + flaws + speech)
- Profile persistence and injection into context
- Consistent character voice across sessions

## License

MIT
