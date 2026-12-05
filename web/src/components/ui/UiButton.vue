<script setup lang="ts">
/**
 * SPEC-UI §4.1 — `UiButton` (origem: `ActionButton`, `Home.tsx:55-57`).
 * `carregando` trava double-click (botão em voo) via `disabled` + `aria-busy`.
 */
withDefaults(
  defineProps<{
    variante?: "dark" | "green" | "light";
    tipo?: "button" | "submit" | "reset";
    carregando?: boolean;
    bloqueado?: boolean;
  }>(),
  { variante: "dark", tipo: "button", carregando: false, bloqueado: false },
);

const CORES: Record<string, string> = {
  dark: "bg-[#1f1f23] text-white hover:bg-zinc-800",
  green: "bg-emerald-200 text-emerald-950 hover:bg-emerald-300",
  light: "bg-white text-zinc-900 hover:bg-[#f2ede1]",
};
</script>

<template>
  <button
    :type="tipo"
    :disabled="bloqueado || carregando"
    :aria-busy="carregando ? 'true' : undefined"
    class="nb-button inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold"
    :class="CORES[variante]"
  >
    <span
      v-if="carregando"
      class="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-hidden="true"
    />
    <slot />
  </button>
</template>
