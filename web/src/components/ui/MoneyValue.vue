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

const { formatar } = useMoney();

const texto = computed(() => {
  const valor = props.negativo ? -Math.abs(props.centavos) : props.centavos;
  return formatar(valor);
});

const sinal = computed(() => {
  if (props.negativo) return "− ";
  if (props.tipo === "entrada") return "+ ";
  if (props.tipo === "saida") return "− ";
  return "";
});

const classe = computed(() => {
  if (props.tipo === "entrada") return "text-emerald-700";
  if (props.negativo) return "text-rose-700";
  return "text-zinc-950";
});
</script>

<template>
  <span class="font-mono-num whitespace-nowrap tabular-nums" :class="classe"
    ><span aria-hidden="true">{{ sinal }}</span
    ><span class="sr-only">{{ sinal.trim() }}</span>{{ texto }}</span
  >
</template>
