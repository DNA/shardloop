<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  show: boolean
  modelValue: { systemPrompt: string; model: string }
  availableModels: string[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: { systemPrompt: string; model: string }]
  close: []
}>()

const localPrompt = ref(props.modelValue.systemPrompt)
const localModel = ref(props.modelValue.model)

// Sync local state when modal opens
watch(
  () => props.show,
  (visible) => {
    if (visible) {
      localPrompt.value = props.modelValue.systemPrompt
      localModel.value = props.modelValue.model
    }
  }
)

function save() {
  emit('update:modelValue', {
    systemPrompt: localPrompt.value,
    model: localModel.value,
  })
  emit('close')
}

function cancel() {
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="show"
      data-testid="settings-modal"
      class="fixed inset-0 z-50 flex items-center justify-center"
    >
      <!-- Backdrop -->
      <div
        class="absolute inset-0 bg-black/70 backdrop-blur-sm"
        @click="cancel"
      ></div>

      <!-- Panel -->
      <div class="relative z-10 mx-4 w-full max-w-lg rounded-2xl border border-slate-700 bg-zinc-900 p-6 shadow-2xl">
        <h2 class="mb-5 font-display text-lg tracking-wide text-slate-100">
          &#x2699; Session Settings
        </h2>

        <!-- System prompt -->
        <label class="mb-1.5 block font-mono text-xs font-semibold uppercase tracking-widest text-slate-400">
          System Prompt
        </label>
        <textarea
          v-model="localPrompt"
          class="mb-5 w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 font-prose text-sm leading-relaxed text-slate-100 placeholder-slate-500 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
          style="min-height: 180px"
          placeholder="System prompt..."
        ></textarea>

        <!-- Model selector -->
        <label class="mb-1.5 block font-mono text-xs font-semibold uppercase tracking-widest text-slate-400">
          Model
        </label>
        <select
          v-model="localModel"
          class="mb-6 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 font-mono text-sm text-slate-100 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
        >
          <option v-for="m in availableModels" :key="m" :value="m">{{ m }}</option>
        </select>

        <!-- Actions -->
        <div class="flex justify-end gap-3">
          <button
            class="rounded-xl border border-slate-700 px-5 py-2.5 font-mono text-sm text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
            @click="cancel"
          >
            Cancel
          </button>
          <button
            class="rounded-xl bg-violet-500 px-5 py-2.5 font-mono text-sm font-semibold text-white transition-colors hover:bg-violet-600"
            @click="save"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
