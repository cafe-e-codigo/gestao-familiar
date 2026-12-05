<script setup lang="ts">
import type { Component } from "vue";

/**
 * SPEC-UI §4.1 — `MetricCard` (`Home.tsx:59-61`), corrigido para A4:
 * texto secundário em `zinc-600` (nunca `zinc-500` abaixo de 18px).
 * O valor NUNCA vem daqui formatado por fora — `MoneyValue`/`useMoney` (INV-A.4).
 */
withDefaults(
  defineProps<{
    rotulo: string;
    valor?: string;
    nota?: string;
    tom?: "branco" | "verde" | "ambar" | "rose";
    icone: Component;
  }>(),
  { tom: "branco", valor: "", nota: undefined },
);

const TONS: Record<string, string> = {
  branco: "bg-white",
  verde: "bg-emerald-100",
  ambar: "bg-amber-100",
  rose: "bg-rose-100",
};
</script>

<template>
  <div class="nb-panel grain sketch-hachure @container min-w-0 overflow-hidden p-4 sm:p-5" :class="TONS[tom]">
    <div class="mb-3 flex items-start justify-between gap-3 sm:mb-5">
      <p class="min-w-0 text-[11px] font-bold uppercase tracking-[.13em] text-zinc-700">{{ rotulo }}</p>
      <span class="nb-chip shrink-0 bg-white p-2">
        <component :is="icone" class="h-4 w-4 text-zinc-900" aria-hidden="true" />
      </span>
    </div>
    <p class="font-mono-num min-w-0 text-[clamp(1.05rem,7.8cqi,1.6rem)] font-bold leading-tight tracking-tight">
      <slot name="valor">{{ valor }}</slot>
    </p>
    <p v-if="nota" class="mt-2 break-words text-xs font-medium text-zinc-600">{{ nota }}</p>
    <div class="min-w-0 break-words">
      <slot />
    </div>
  </div>
</template>
