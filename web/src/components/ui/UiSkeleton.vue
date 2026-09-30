<script setup lang="ts">
/** SPEC-UI §4.2-3 — skelêtone do PRÓPRIO layout (sem spinner central). */
withDefaults(defineProps<{ linhas?: number; bloco?: boolean }>(), {
  linhas: 3,
  bloco: false,
});
</script>

<template>
  <div>
    <span class="sr-only" role="status">Carregando…</span>
    <div aria-hidden="true" class="space-y-3">
      <div v-if="bloco" class="skeleton h-40 w-full" />
      <template v-else>
        <div v-for="linha in linhas" :key="linha" class="skeleton h-5 w-full" />
      </template>
    </div>
  </div>
</template>
