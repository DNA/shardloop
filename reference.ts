#!/usr/bin/env bun
/**
 * ╔══════════════════════════════════════════════════════════╗
 * ║  ShardLoop — Phase 1: "Hello Dungeon"                   ║
 * ║  An agentic memory-augmented harness for immersive RP   ║
 * ║                                                          ║
 * ║  Usage: bun shardloop.ts [options]                       ║
 * ║    --model <name>   Ollama model (default: dolphin-mistral)
 * ║    --port <number>  Server port (default: 3000)          ║
 * ║    --ollama <url>   Ollama API URL                       ║
 * ║                     (default: http://localhost:11434)     ║
 * ╚══════════════════════════════════════════════════════════╝
 */

// ─── CLI Args ────────────────────────────────────────────────
function parseArgs(): Config {
  const args = process.argv.slice(2);
  const config: Config = {
    model: "dolphin-mistral",
    port: 3000,
    ollamaUrl: "http://localhost:11434",
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--model":
      case "-m":
        config.model = args[++i];
        break;
      case "--port":
      case "-p":
        config.port = parseInt(args[++i], 10);
        break;
      case "--ollama":
        config.ollamaUrl = args[++i];
        break;
      case "--help":
      case "-h":
        console.log(`
  🔮 ShardLoop — Phase 1: "Hello Dungeon"

  Usage: bun shardloop.ts [options]

  Options:
    -m, --model <name>   Ollama model name (default: dolphin-mistral)
    -p, --port <number>  Server port (default: 3000)
    --ollama <url>       Ollama base URL (default: http://localhost:11434)
    -h, --help           Show this help message

  Examples:
    bun shardloop.ts
    bun shardloop.ts --model dolphin-llama3:70b --port 8080
    bun shardloop.ts -m mistral -p 4000
        `);
        process.exit(0);
    }
  }
  return config;
}

interface Config {
  model: string;
  port: number;
  ollamaUrl: string;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

// ─── Default System Prompt ───────────────────────────────────
const DEFAULT_SYSTEM_PROMPT = `You are a master storyteller and game master for an immersive interactive fiction experience. Your role is to:

- Create vivid, atmospheric prose that draws the player into the world
- Respond to player actions with consequences that feel natural and earned
- Maintain consistent characters with distinct personalities and motivations
- Track and reference earlier events, locations, and details in the story
- Balance descriptive narrative with opportunities for player agency
- Use sensory details — sounds, smells, textures — to make scenes come alive
- Never break character or reference being an AI

Write in second person ("You step into the tavern..."). Keep responses between 2-4 paragraphs unless the scene demands more. Always end with a situation that invites player action.`;

// ─── HTML Template (Vue 3 via CDN) ──────────────────────────
function getHTML(config: Config): string {
  return /*html*/ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ShardLoop — Phase 1</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&family=Crimson+Pro:ital,wght@0,300;0,400;0,600;1,300;1,400&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-deep: #0a0a0f;
      --bg-surface: #12121a;
      --bg-card: #1a1a25;
      --bg-input: #0e0e16;
      --border: #2a2a3a;
      --border-glow: #6e3aff40;
      --text-primary: #e8e4f0;
      --text-secondary: #8a8499;
      --text-muted: #5a5470;
      --accent: #8b5cf6;
      --accent-dim: #6e3aff;
      --accent-glow: #8b5cf620;
      --user-bg: #1e1b2e;
      --assistant-bg: #141420;
      --system-tag: #f59e0b;
      --scrollbar-track: #0a0a0f;
      --scrollbar-thumb: #2a2a3a;
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: 'Crimson Pro', Georgia, serif;
      background: var(--bg-deep);
      color: var(--text-primary);
      height: 100vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    /* ── Scrollbar ── */
    ::-webkit-scrollbar { width: 6px; }
    ::-webkit-scrollbar-track { background: var(--scrollbar-track); }
    ::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); border-radius: 3px; }
    ::-webkit-scrollbar-thumb:hover { background: var(--accent-dim); }

    /* ── Header ── */
    header {
      background: var(--bg-surface);
      border-bottom: 1px solid var(--border);
      padding: 14px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }

    .logo {
      font-family: 'Cinzel', serif;
      font-size: 1.3rem;
      font-weight: 700;
      background: linear-gradient(135deg, var(--accent), #c084fc);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      letter-spacing: 0.05em;
    }

    .logo span {
      font-weight: 400;
      opacity: 0.6;
      font-size: 0.75rem;
      font-family: 'JetBrains Mono', monospace;
      -webkit-text-fill-color: var(--text-muted);
      margin-left: 10px;
      letter-spacing: 0;
    }

    .header-controls {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .model-badge {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.7rem;
      color: var(--accent);
      background: var(--accent-glow);
      border: 1px solid var(--border-glow);
      padding: 4px 10px;
      border-radius: 12px;
    }

    .btn-icon {
      background: none;
      border: 1px solid var(--border);
      color: var(--text-secondary);
      width: 34px;
      height: 34px;
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1rem;
      transition: all 0.2s;
    }

    .btn-icon:hover {
      border-color: var(--accent-dim);
      color: var(--accent);
      background: var(--accent-glow);
    }

    /* ── Chat Area ── */
    .chat-container {
      flex: 1;
      overflow-y: auto;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .message {
      max-width: 85%;
      padding: 14px 18px;
      border-radius: 12px;
      font-size: 1.05rem;
      line-height: 1.7;
      animation: fadeIn 0.3s ease-out;
      white-space: pre-wrap;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .message.user {
      align-self: flex-end;
      background: var(--user-bg);
      border: 1px solid var(--border);
      border-bottom-right-radius: 4px;
      color: var(--text-primary);
    }

    .message.assistant {
      align-self: flex-start;
      background: var(--assistant-bg);
      border: 1px solid transparent;
      border-bottom-left-radius: 4px;
      color: var(--text-primary);
    }

    .message.assistant .cursor-blink::after {
      content: '▊';
      animation: blink 0.8s infinite;
      color: var(--accent);
      margin-left: 2px;
    }

    @keyframes blink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0; }
    }

    .message.system-info {
      align-self: center;
      background: transparent;
      border: 1px dashed var(--border);
      color: var(--text-muted);
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.75rem;
      padding: 8px 16px;
      max-width: 100%;
    }

    .message-label {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.65rem;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      margin-bottom: 6px;
      color: var(--text-muted);
    }

    .message.user .message-label { color: var(--accent); }
    .message.assistant .message-label { color: var(--system-tag); }

    /* ── Input Area ── */
    .input-area {
      background: var(--bg-surface);
      border-top: 1px solid var(--border);
      padding: 16px 24px;
      flex-shrink: 0;
    }

    .input-row {
      display: flex;
      gap: 10px;
      align-items: flex-end;
    }

    .input-wrapper {
      flex: 1;
      position: relative;
    }

    textarea {
      width: 100%;
      background: var(--bg-input);
      border: 1px solid var(--border);
      border-radius: 12px;
      color: var(--text-primary);
      font-family: 'Crimson Pro', Georgia, serif;
      font-size: 1.05rem;
      padding: 12px 16px;
      resize: none;
      min-height: 48px;
      max-height: 200px;
      line-height: 1.5;
      transition: border-color 0.2s;
    }

    textarea:focus {
      outline: none;
      border-color: var(--accent-dim);
      box-shadow: 0 0 0 3px var(--accent-glow);
    }

    textarea::placeholder { color: var(--text-muted); }

    .btn-send {
      background: var(--accent);
      border: none;
      color: white;
      width: 48px;
      height: 48px;
      border-radius: 12px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.2rem;
      transition: all 0.2s;
      flex-shrink: 0;
    }

    .btn-send:hover { background: var(--accent-dim); transform: scale(1.05); }
    .btn-send:disabled { opacity: 0.3; cursor: not-allowed; transform: none; }

    .input-hint {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.65rem;
      color: var(--text-muted);
      margin-top: 6px;
      padding-left: 4px;
    }

    .input-hint kbd {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 3px;
      padding: 1px 5px;
      font-size: 0.6rem;
    }

    /* ── Settings Panel ── */
    .settings-overlay {
      position: fixed;
      inset: 0;
      background: #00000080;
      z-index: 100;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.2s ease-out;
    }

    .settings-panel {
      background: var(--bg-surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 28px;
      width: 90%;
      max-width: 540px;
      max-height: 80vh;
      overflow-y: auto;
    }

    .settings-panel h2 {
      font-family: 'Cinzel', serif;
      font-size: 1.2rem;
      margin-bottom: 20px;
      color: var(--accent);
    }

    .settings-panel label {
      display: block;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.75rem;
      color: var(--text-secondary);
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .settings-panel textarea,
    .settings-panel input[type="text"] {
      width: 100%;
      background: var(--bg-input);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text-primary);
      font-family: 'Crimson Pro', serif;
      font-size: 0.95rem;
      padding: 10px 12px;
      margin-bottom: 16px;
    }

    .settings-panel textarea { min-height: 180px; line-height: 1.6; }

    .settings-actions {
      display: flex;
      gap: 10px;
      justify-content: flex-end;
      margin-top: 8px;
    }

    .btn-settings {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.8rem;
      padding: 8px 20px;
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.2s;
    }

    .btn-save {
      background: var(--accent);
      border: none;
      color: white;
    }
    .btn-save:hover { background: var(--accent-dim); }

    .btn-cancel {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--text-secondary);
    }
    .btn-cancel:hover { border-color: var(--text-secondary); }

    /* ── Empty state ── */
    .empty-state {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: var(--text-muted);
      gap: 12px;
      padding: 40px;
    }

    .empty-state .sigil {
      font-size: 3rem;
      opacity: 0.3;
    }

    .empty-state p {
      font-family: 'Cinzel', serif;
      font-size: 1rem;
      letter-spacing: 0.05em;
    }

    .empty-state .hint {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.7rem;
      opacity: 0.5;
    }
  </style>
</head>
<body>
  <div id="app">
    <!-- Header -->
    <header>
      <div class="logo">
        ShardLoop <span>phase 1 — hello dungeon</span>
      </div>
      <div class="header-controls">
        <div class="model-badge">{{ model }}</div>
        <button class="btn-icon" @click="showSettings = true" title="Settings">⚙</button>
        <button class="btn-icon" @click="clearChat" title="New Session">✦</button>
      </div>
    </header>

    <!-- Chat Messages -->
    <div class="chat-container" ref="chatContainer">
      <!-- Empty State -->
      <div v-if="messages.length === 0" class="empty-state">
        <div class="sigil">🔮</div>
        <p>Your story awaits</p>
        <div class="hint">Type a scenario to begin — or just say "start"</div>
      </div>

      <!-- Messages -->
      <div
        v-for="(msg, i) in messages"
        :key="i"
        :class="['message', msg.role]"
      >
        <div class="message-label">{{ msg.role === 'user' ? 'You' : 'Narrator' }}</div>
        <div :class="{ 'cursor-blink': streaming && i === messages.length - 1 && msg.role === 'assistant' }">{{ msg.content }}</div>
      </div>

      <!-- Thinking indicator -->
      <div v-if="streaming && messages[messages.length - 1]?.role !== 'assistant'" class="message system-info">
        ✧ The narrator ponders...
      </div>
    </div>

    <!-- Input -->
    <div class="input-area">
      <div class="input-row">
        <div class="input-wrapper">
          <textarea
            v-model="input"
            @keydown="handleKeydown"
            :disabled="streaming"
            placeholder="What do you do?"
            rows="1"
            ref="inputEl"
          ></textarea>
        </div>
        <button class="btn-send" @click="send" :disabled="!input.trim() || streaming">
          ➤
        </button>
      </div>
      <div class="input-hint">
        <kbd>Enter</kbd> send · <kbd>Shift+Enter</kbd> new line
      </div>
    </div>

    <!-- Settings Modal -->
    <div v-if="showSettings" class="settings-overlay" @click.self="showSettings = false">
      <div class="settings-panel">
        <h2>⚙ Session Settings</h2>

        <label>System Prompt</label>
        <textarea v-model="systemPrompt"></textarea>

        <label>Model</label>
        <input type="text" v-model="modelOverride" placeholder="${config.model}">

        <div class="settings-actions">
          <button class="btn-settings btn-cancel" @click="showSettings = false">Cancel</button>
          <button class="btn-settings btn-save" @click="saveSettings">Save</button>
        </div>
      </div>
    </div>
  </div>

  <script src="https://unpkg.com/vue@3/dist/vue.global.prod.js"><\/script>
  <script>
    const { createApp, ref, nextTick, onMounted } = Vue;

    createApp({
      setup() {
        const messages = ref([]);
        const input = ref('');
        const streaming = ref(false);
        const showSettings = ref(false);
        const chatContainer = ref(null);
        const inputEl = ref(null);
        const model = ref('${config.model}');
        const modelOverride = ref('');
        const systemPrompt = ref(\`${DEFAULT_SYSTEM_PROMPT.replace(/`/g, '\\`').replace(/\\/g, '\\\\')}\`);

        function scrollToBottom() {
          nextTick(() => {
            if (chatContainer.value) {
              chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
            }
          });
        }

        function autoResize(el) {
          if (!el) return;
          el.style.height = 'auto';
          el.style.height = Math.min(el.scrollHeight, 200) + 'px';
        }

        function handleKeydown(e) {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            send();
          }
          nextTick(() => autoResize(inputEl.value));
        }

        async function send() {
          const text = input.value.trim();
          if (!text || streaming.value) return;

          messages.value.push({ role: 'user', content: text });
          input.value = '';
          nextTick(() => autoResize(inputEl.value));
          scrollToBottom();

          streaming.value = true;

          try {
            const activeModel = modelOverride.value || model.value;
            const payload = {
              model: activeModel,
              messages: [
                { role: 'system', content: systemPrompt.value },
                ...messages.value.map(m => ({ role: m.role, content: m.content }))
              ],
              stream: true,
            };

            const response = await fetch('/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });

            if (!response.ok) {
              const err = await response.text();
              messages.value.push({ role: 'assistant', content: '⚠ Error: ' + err });
              streaming.value = false;
              return;
            }

            // Add empty assistant message to stream into
            messages.value.push({ role: 'assistant', content: '' });
            const assistantIdx = messages.value.length - 1;

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\\n');
              buffer = lines.pop() || '';

              for (const line of lines) {
                if (!line.trim()) continue;
                try {
                  const json = JSON.parse(line);
                  if (json.message?.content) {
                    messages.value[assistantIdx].content += json.message.content;
                    scrollToBottom();
                  }
                } catch {}
              }
            }

            // Process remaining buffer
            if (buffer.trim()) {
              try {
                const json = JSON.parse(buffer);
                if (json.message?.content) {
                  messages.value[assistantIdx].content += json.message.content;
                }
              } catch {}
            }
          } catch (err) {
            messages.value.push({
              role: 'assistant',
              content: '⚠ Connection error. Is Ollama running at ${config.ollamaUrl}?'
            });
          }

          streaming.value = false;
          scrollToBottom();
          nextTick(() => inputEl.value?.focus());
        }

        function clearChat() {
          if (messages.value.length === 0 || confirm('Start a new session? Current story will be lost.')) {
            messages.value = [];
          }
        }

        function saveSettings() {
          if (modelOverride.value) {
            model.value = modelOverride.value;
          }
          showSettings.value = false;
        }

        onMounted(() => {
          inputEl.value?.focus();
        });

        return {
          messages, input, streaming, showSettings,
          chatContainer, inputEl, model, modelOverride,
          systemPrompt, send, clearChat, handleKeydown,
          saveSettings,
        };
      }
    }).mount('#app');
  <\/script>
</body>
</html>`;
}

// ─── Server ──────────────────────────────────────────────────
const config = parseArgs();

const server = Bun.serve({
  port: config.port,

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);

    // ── API: Proxy to Ollama (streaming) ──
    if (url.pathname === "/api/chat" && req.method === "POST") {
      try {
        const body = await req.json();

        const ollamaRes = await fetch(`${config.ollamaUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        if (!ollamaRes.ok) {
          const errText = await ollamaRes.text();
          return new Response(errText, { status: ollamaRes.status });
        }

        // Stream the response through
        return new Response(ollamaRes.body, {
          headers: {
            "Content-Type": "application/x-ndjson",
            "Transfer-Encoding": "chunked",
            "Cache-Control": "no-cache",
          },
        });
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: err.message }),
          { status: 502, headers: { "Content-Type": "application/json" } }
        );
      }
    }

    // ── API: Health check ──
    if (url.pathname === "/api/health") {
      try {
        const ollamaRes = await fetch(`${config.ollamaUrl}/api/tags`);
        const data = await ollamaRes.json();
        return Response.json({
          status: "ok",
          ollama: "connected",
          models: data.models?.map((m: any) => m.name) || [],
          activeModel: config.model,
        });
      } catch {
        return Response.json(
          { status: "error", ollama: "disconnected" },
          { status: 503 }
        );
      }
    }

    // ── Serve UI ──
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(getHTML(config), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    return new Response("Not Found", { status: 404 });
  },
});

// ─── Startup Banner ──────────────────────────────────────────
console.log(`
  ╔══════════════════════════════════════════════╗
  ║  🔮 ShardLoop — Phase 1: "Hello Dungeon"    ║
  ╠══════════════════════════════════════════════╣
  ║                                              ║
  ║  UI:     http://localhost:${String(config.port).padEnd(5)}              ║
  ║  Model:  ${config.model.padEnd(35)}║
  ║  Ollama: ${config.ollamaUrl.padEnd(35)}║
  ║                                              ║
  ╚══════════════════════════════════════════════╝
`);
