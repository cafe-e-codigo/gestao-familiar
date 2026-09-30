<script setup lang="ts">
/** SPEC-UI §4.1 — eyebrow + h2 + ação à direita (`Home.tsx:59`). */
defineProps<{ eyebrow?: string; titulo: string }>();
</script>

<template>
  <div class="mb-5 flex items-end justify-between gap-4">
    <div>
      <p
        v-if="eyebrow"
        class="mb-1 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600"
      >
        {{ eyebrow }}
      </p>
      <h2 class="font-display text-2xl font-bold tracking-tight">{{ titulo }}</h2>
    </div>
    <div><slot name="acao" /></div>
  </div>
</template>
