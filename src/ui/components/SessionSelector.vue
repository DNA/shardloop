<script setup lang="ts">
import { computed } from 'vue'

interface Session {
  id: string
  name: string
  model: string
  systemPrompt: string
  createdAt: string
  updatedAt: string
}

const props = defineProps<{
  sessions: Session[]
  currentSessionId: string | null
}>()

const emit = defineEmits<{
  select: [id: string]
  create: []
}>()

const sorted = computed(() =>
  [...props.sessions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )
)

function formatDate(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div class="flex items-center gap-2">
    <select
      data-testid="session-selector"
      class="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-300 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
      :value="currentSessionId ?? ''"
      @change="emit('select', ($event.target as HTMLSelectElement).value)"
    >
      <option v-if="sorted.length === 0" value="" disabled>No sessions</option>
      <option
        v-for="s in sorted"
        :key="s.id"
        :value="s.id"
      >
        {{ s.name || 'Untitled' }} &mdash; {{ formatDate(s.createdAt) }}
      </option>
    </select>

    <button
      data-testid="new-session-btn"
      class="rounded-lg border border-slate-700 bg-zinc-800 px-3 py-1.5 font-mono text-xs text-violet-400 transition-colors hover:border-violet-600 hover:text-violet-300"
      @click="emit('create')"
    >
      &#x2726; New Session
    </button>
  </div>
</template>
