<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import ChatMessage from './ChatMessage.vue'

const props = defineProps<{
  messages: { role: string; content: string; durationMs?: number; modelName?: string }[]
  streaming: boolean
}>()

const emit = defineEmits<{
  regenerate: [index: number]
}>()

const scrollContainer = ref<HTMLElement | null>(null)

function scrollToBottom() {
  nextTick(() => {
    const el = scrollContainer.value
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  })
}

watch(
  () => props.messages.length,
  () => scrollToBottom()
)

// Also scroll when streaming content updates (last message content changes)
watch(
  () => props.messages[props.messages.length - 1]?.content,
  () => scrollToBottom()
)
</script>

<template>
  <main ref="scrollContainer" class="flex-1 overflow-y-auto px-6 py-6">
    <div class="mx-auto flex max-w-3xl flex-col gap-4">
      <ChatMessage
        v-for="(msg, i) in messages"
        :key="i"
        :message="msg"
        :is-streaming="streaming && i === messages.length - 1 && msg.role === 'assistant'"
        :duration-ms="msg.durationMs"
        :model-name="msg.modelName"
        :show-regenerate="!streaming && msg.role === 'assistant'"
        @regenerate="emit('regenerate', i)"
      />

      <!-- Thinking indicator when streaming but no assistant message yet -->
      <div
        v-if="streaming && (messages.length === 0 || messages[messages.length - 1].role !== 'assistant')"
        class="message-enter flex justify-start"
      >
        <div class="rounded-2xl bg-zinc-900/80 px-5 py-3.5">
          <span class="mb-1.5 block font-mono text-[0.65rem] font-semibold uppercase tracking-widest text-amber-500">
            Narrator
          </span>
          <span class="font-prose text-sm text-slate-400 italic cursor-blink">
            &#x2727; The narrator ponders&hellip;
          </span>
        </div>
      </div>
    </div>
  </main>
</template>
