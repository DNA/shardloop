<script setup lang="ts">
defineProps<{
  message: { role: string; content: string }
  isStreaming?: boolean
}>()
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
      <span
        class="mb-1.5 block font-mono text-[0.65rem] font-semibold uppercase tracking-widest"
        :class="message.role === 'user' ? 'text-violet-500' : 'text-amber-500'"
      >
        {{ message.role === 'user' ? 'You' : 'Narrator' }}
      </span>

      <!-- Content -->
      <div
        class="font-prose text-base leading-relaxed text-slate-100 whitespace-pre-wrap"
        :class="{ 'cursor-blink': isStreaming }"
      >{{ message.content }}</div>
    </div>
  </div>
</template>
