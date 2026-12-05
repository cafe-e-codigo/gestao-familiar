<script setup lang="ts">
withDefaults(
  defineProps<{ tom?: "branco" | "ambar" | "verde" | "rose" | "violet" | "escuro" }>(),
  { tom: "branco" },
);

const TONS: Record<string, string> = {
  branco: "bg-white",
  ambar: "bg-amber-100",
  verde: "bg-emerald-100",
  rose: "bg-rose-100",
  violet: "bg-violet-100",
  escuro: "bg-zinc-950 text-white",
};
</script>

<template>
  <div class="nb-panel min-w-0 rounded-2xl" :class="TONS[tom]">
    <slot />
  </div>
</template>
