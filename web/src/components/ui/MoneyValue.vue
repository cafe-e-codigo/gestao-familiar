<script setup lang="ts">
import { computed } from "vue";
import { useMoney } from "@/composables/useMoney";

/**
 * SPEC-UI §4.1 — `MoneyValue`: `font-mono-num tabular-nums` + sinal.
 * NUNCA calcula: só apresenta centavos inteiros vindos do contrato (INV-A.4).
 */
const props = withDefaults(
  defineProps<{
    centavos: number;
    tipo?: "entrada" | "saida" | "neutro";
    negativo?: boolean;
  }>(),
  { tipo: "neutro", negativo: false },
);

const { formatarAbsoluto } = useMoney();

const ehNegativo = computed(() => props.negativo || props.centavos < 0);

const texto = computed(() => formatarAbsoluto(props.centavos));

const sinal = computed(() => {
  if (ehNegativo.value || props.tipo === "saida") return "− ";
  if (props.tipo === "entrada") return "+ ";
  return "";
});

const classe = computed(() => {
  if (props.tipo === "entrada" && !ehNegativo.value) return "text-emerald-700";
  if (ehNegativo.value) return "text-rose-700";
  return "text-zinc-950";
});
</script>

<template>
  <span class="font-mono-num whitespace-nowrap tabular-nums" :class="classe"
    ><span aria-hidden="true">{{ sinal }}</span
    ><span class="sr-only">{{ sinal.trim() }}</span>{{ texto }}</span
  >
</template>
