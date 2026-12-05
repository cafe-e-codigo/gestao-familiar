<script setup lang="ts">
/** SPEC-UI §4.1 — eyebrow + h2 + ação à direita (`Home.tsx:59`). */
defineProps<{ id?: string; eyebrow?: string; titulo: string }>();
</script>

<template>
  <div class="mb-4 flex flex-col items-start gap-2.5 sm:mb-5 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
    <div class="min-w-0">
      <p
        v-if="eyebrow"
        class="mb-1 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600"
      >
        {{ eyebrow }}
      </p>
      <h2 :id="id" class="font-display text-2xl leading-tight tracking-tight sm:text-3xl">{{ titulo }}</h2>
    </div>
    <div v-if="$slots.acao" class="w-full min-w-0 sm:w-auto sm:shrink-0"><slot name="acao" /></div>
  </div>
</template>
