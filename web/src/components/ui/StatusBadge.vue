<script setup lang="ts">
import { computed } from "vue";
import { icones } from "@/app/icons";

/**
 * SPEC-UI §4.1 — `StatusBadge` (`Home.tsx:69-70`): texto SEMPRE visível,
 * nunca só cor (WCAG 1.4.1).
 */
const props = withDefaults(
  defineProps<{
    status: "pago" | "pendente" | "atrasado";
    tipo?: "entrada" | "saida" | "transferencia";
  }>(),
  { tipo: "saida" },
);

const CONFIG = {
  pago: { rotulo: "Pago", classes: "bg-emerald-200 text-emerald-950", icone: icones.confirmar },
  pendente: { rotulo: "Pendente", classes: "bg-amber-200 text-amber-950", icone: icones.calendario },
  atrasado: { rotulo: "Atrasado", classes: "bg-rose-200 text-rose-950", icone: icones.alerta },
} as const;

const atual = computed(() => CONFIG[props.status]);
const rotuloExibido = computed(() =>
  props.status === "pago" && props.tipo === "entrada" ? "Recebido" : atual.value.rotulo,
);
</script>

<template>
  <span
    class="nb-chip inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold"
    :class="atual.classes"
  >
    <component :is="atual.icone" class="h-3 w-3" aria-hidden="true" />
    {{ rotuloExibido }}
  </span>
</template>
