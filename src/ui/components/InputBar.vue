<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'

defineProps<{
  disabled?: boolean
}>()

const emit = defineEmits<{
  send: [text: string]
}>()

const input = ref('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)

function autoResize() {
  const el = textareaRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 200) + 'px'
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submit()
  }
}

function submit() {
  const text = input.value.trim()
  if (!text) return
  emit('send', text)
  input.value = ''
  nextTick(() => {
    autoResize()
    textareaRef.value?.focus()
  })
}

onMounted(() => {
  textareaRef.value?.focus()
})
</script>

<template>
  <footer class="shrink-0 border-t border-slate-700 bg-zinc-900 px-6 py-4">
    <div class="flex items-end gap-2.5">
      <textarea
        ref="textareaRef"
        v-model="input"
        data-testid="input-textarea"
        class="flex-1 resize-none rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 font-prose text-base text-slate-100 placeholder-slate-500 transition-colors focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
        placeholder="What do you do?"
        rows="1"
        :disabled="disabled"
        @input="autoResize"
        @keydown="handleKeydown"
      ></textarea>
      <button
        data-testid="send-btn"
        class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl text-white transition-all"
        :class="
          !input.trim() || disabled
            ? 'cursor-not-allowed bg-violet-500/40'
            : 'bg-violet-500 hover:bg-violet-600 hover:scale-105'
        "
        :disabled="!input.trim() || disabled"
        @click="submit"
      >
        &#x27A4;
      </button>
    </div>
    <p class="mt-1.5 pl-1 font-mono text-[0.65rem] text-slate-500">
      <kbd class="rounded border border-slate-700 bg-zinc-800 px-1.5 py-0.5 text-[0.6rem]">Enter</kbd> send
      &middot;
      <kbd class="rounded border border-slate-700 bg-zinc-800 px-1.5 py-0.5 text-[0.6rem]">Shift+Enter</kbd> new line
    </p>
  </footer>
</template>
