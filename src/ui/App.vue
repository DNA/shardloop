<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { DEFAULT_SYSTEM_PROMPT, DEFAULT_MODEL } from '../defaults'
import ChatView from './components/ChatView.vue'
import InputBar from './components/InputBar.vue'
import EmptyState from './components/EmptyState.vue'
import SettingsModal from './components/SettingsModal.vue'
import SessionSelector from './components/SessionSelector.vue'

interface Session {
  id: string
  name: string
  model: string
  systemPrompt: string
  createdAt: string
  updatedAt: string
}

interface Message {
  id: number
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  model?: string
}

// --- State ---
const messages = ref<{ role: string; content: string }[]>([])
const streaming = ref(false)
const currentSessionId = ref<string | null>(null)
const showSettings = ref(false)
const model = ref(DEFAULT_MODEL)
const systemPrompt = ref(DEFAULT_SYSTEM_PROMPT)
const sessions = ref<Session[]>([])
const models = ref<string[]>([])

// --- Settings binding ---
const settingsValue = ref({ systemPrompt: systemPrompt.value, model: model.value })

function onSettingsUpdate(val: { systemPrompt: string; model: string }) {
  settingsValue.value = val
  systemPrompt.value = val.systemPrompt
  model.value = val.model
}

// --- API helpers ---
async function fetchHealth() {
  try {
    const res = await fetch('/api/health')
    const data = await res.json()
    if (data.models?.length) {
      models.value = data.models
    }
    if (data.activeModel) {
      model.value = data.activeModel
    }
  } catch {
    // Ollama may not be running yet — that's fine
  }
}

async function fetchSessions() {
  try {
    const res = await fetch('/api/sessions')
    sessions.value = await res.json()
  } catch {
    sessions.value = []
  }
}

async function loadSession(id: string) {
  try {
    const res = await fetch(`/api/sessions/${id}`)
    const data = await res.json()
    currentSessionId.value = id
    messages.value = (data.history as Message[]).map((t) => ({
      role: t.role,
      content: t.content,
    }))
    if (data.session) {
      model.value = data.session.model
      systemPrompt.value = data.session.systemPrompt || DEFAULT_SYSTEM_PROMPT
      settingsValue.value = { systemPrompt: systemPrompt.value, model: model.value }
    }
  } catch {
    // Session load failed — start fresh
  }
}

async function createSession() {
  try {
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model.value,
        systemPrompt: systemPrompt.value,
      }),
    })
    const session: Session = await res.json()
    sessions.value.unshift(session)
    currentSessionId.value = session.id
    messages.value = []
  } catch {
    // Session creation failed
  }
}

function onSelectSession(id: string) {
  loadSession(id)
}

// --- NDJSON streaming chat ---
async function sendMessage(text: string) {
  // Add user message immediately
  messages.value.push({ role: 'user', content: text })

  // Build the messages payload (system + full history)
  const chatMessages = [
    { role: 'system', content: systemPrompt.value },
    ...messages.value.map((m) => ({ role: m.role, content: m.content })),
  ]

  streaming.value = true

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model.value,
        messages: chatMessages,
        stream: true,
        sessionId: currentSessionId.value,
      }),
    })

    if (!res.ok || !res.body) {
      streaming.value = false
      return
    }

    // Add empty assistant message to fill in
    messages.value.push({ role: 'assistant', content: '' })
    const assistantIdx = messages.value.length - 1

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      // Keep the last (possibly incomplete) line in the buffer
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        try {
          const parsed = JSON.parse(trimmed)
          if (parsed.message?.content) {
            messages.value[assistantIdx].content += parsed.message.content
          }
          if (parsed.done) {
            // Stream finished — update session ID if returned
            if (parsed.sessionId) {
              currentSessionId.value = parsed.sessionId
              await fetchSessions()
            }
          }
        } catch {
          // Skip malformed JSON lines
        }
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      try {
        const parsed = JSON.parse(buffer.trim())
        if (parsed.message?.content) {
          messages.value[assistantIdx].content += parsed.message.content
        }
        if (parsed.done && parsed.sessionId) {
          currentSessionId.value = parsed.sessionId
          await fetchSessions()
        }
      } catch {
        // Ignore trailing partial data
      }
    }
  } catch {
    // Network error — leave partial message as-is
  } finally {
    streaming.value = false
  }
}

// --- Lifecycle ---
onMounted(async () => {
  await Promise.all([fetchHealth(), fetchSessions()])

  // Load most recent session if any exist
  if (sessions.value.length > 0) {
    const newest = [...sessions.value].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )[0]
    await loadSession(newest.id)
  }
})
</script>

<template>
  <div class="flex h-screen flex-col bg-slate-950 text-slate-100">
    <!-- Header -->
    <header class="flex shrink-0 items-center justify-between border-b border-slate-700 bg-zinc-900 px-6 py-3.5">
      <div class="flex items-center gap-3">
        <h1 class="bg-gradient-to-br from-violet-500 to-violet-300 bg-clip-text font-display text-xl font-bold tracking-wide text-transparent">
          ShardLoop
        </h1>
        <span class="font-mono text-xs text-slate-500">phase 1</span>
        <span class="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[0.65rem] text-violet-400">
          {{ model }}
        </span>
      </div>

      <div class="flex items-center gap-3">
        <SessionSelector
          :sessions="sessions"
          :current-session-id="currentSessionId"
          @select="onSelectSession"
          @create="createSession"
        />
        <button
          data-testid="settings-btn"
          class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
          title="Settings"
          @click="showSettings = true"
        >
          &#x2699;
        </button>
      </div>
    </header>

    <!-- Main area -->
    <ChatView
      v-if="messages.length > 0 || streaming"
      :messages="messages"
      :streaming="streaming"
    />
    <EmptyState v-else />

    <!-- Input -->
    <InputBar :disabled="streaming" @send="sendMessage" />

    <!-- Settings modal -->
    <SettingsModal
      :show="showSettings"
      :model-value="settingsValue"
      :available-models="models"
      @update:model-value="onSettingsUpdate"
      @close="showSettings = false"
    />
  </div>
</template>
