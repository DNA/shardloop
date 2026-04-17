<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  message: { role: string; content: string }
  isStreaming?: boolean
  durationMs?: number
  modelName?: string
  showRegenerate?: boolean
}>()

const emit = defineEmits<{
  regenerate: []
}>()

const formattedDuration = computed(() => {
  if (!props.durationMs) return null
  const secs = props.durationMs / 1000
  if (secs < 60) return `${secs.toFixed(1)}s`
  const mins = Math.floor(secs / 60)
  const rem = secs % 60
  return `${mins}m ${rem.toFixed(0)}s`
})
</script>

<template>
  <div
    class="message-enter flex"
    :class="message.role === 'user' ? 'justify-end' : 'justify-start'"
  >
    <div
      :data-testid="message.role === 'user' ? 'message-user' : 'message-assistant'"
      class="max-w-[85%] rounded-2xl px-5 py-3.5"
      :class="
        message.role === 'user'
          ? 'border border-slate-700 bg-slate-800/50'
          : 'bg-zinc-900/80'
      "
    >
      <!-- Role label -->
      <div class="mb-1.5 flex items-baseline gap-2">
        <span
          class="font-mono text-[0.65rem] font-semibold uppercase tracking-widest"
          :class="message.role === 'user' ? 'text-violet-500' : 'text-amber-500'"
        >
          {{ message.role === 'user' ? 'You' : 'Narrator' }}
        </span>
        <span v-if="formattedDuration" class="font-mono text-[0.6rem] text-slate-600">
          {{ formattedDuration }}<template v-if="modelName"> ({{ modelName }})</template>
        </span>
      </div>

      <!-- Content -->
      <div
        class="font-prose text-base leading-relaxed text-slate-100 whitespace-pre-wrap"
        :class="{ 'cursor-blink': isStreaming }"
      >{{ message.content }}</div>

      <!-- Regenerate -->
      <button
        v-if="showRegenerate"
        class="mt-2 font-mono text-[0.6rem] text-slate-600 transition-colors hover:text-violet-400"
        title="Regenerate response"
        @click="emit('regenerate')"
      >&#x21bb; Regenerate</button>
    </div>
  </div>
</template>
