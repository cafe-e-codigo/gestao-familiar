<script setup lang="ts">
import { computed } from "vue";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import UiButton from "./UiButton.vue";

/**
 * SPEC-UI §4.2-3 / §7 — estado de erro: mensagem + "Tentar novamente".
 * 5xx e rede/timeout mostram mensagem genérica — NUNCA `detail` técnico.
 * O slot `acoes` carrega a ação sugerida pelo `code` (ex.: "Desfazer pagamento").
 */
const props = withDefaults(
  defineProps<{
    falha?: ErroApi | null;
    titulo?: string;
    tentarNovamente?: boolean;
  }>(),
  { falha: null, titulo: undefined, tentarNovamente: true },
);

const emit = defineEmits<{ tentar: [] }>();

const mensagem = computed(() => {
  if (!props.falha) return "Não foi possível carregar os dados.";
  if (props.falha.ehRede) return "Sem conexão com o servidor. Verifique e tente de novo.";
  if (props.falha.status >= 500 || props.falha.status === 0)
    return "Falha do servidor. Tente novamente em instantes.";
  return props.falha.detail ?? "Não foi possível concluir a operação.";
});

const titulo = computed(() => props.titulo ?? "Algo deu errado");
</script>

<template>
  <div
    class="nb-panel min-w-0 rounded-2xl bg-rose-50 p-4 text-center sm:p-6"
    role="alert"
    aria-live="assertive"
  >
    <span class="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-rose-200">
      <component :is="icones.alerta" class="h-5 w-5 text-rose-950" aria-hidden="true" />
    </span>
    <p class="font-display text-lg font-bold text-rose-950">{{ titulo }}</p>
    <p class="mx-auto mt-1 max-w-md text-sm font-medium text-zinc-700">{{ mensagem }}</p>
    <div class="mt-5 flex flex-wrap items-center justify-center gap-3">
      <slot name="acoes" />
      <UiButton v-if="tentarNovamente" variante="light" @click="emit('tentar')">
        Tentar novamente
      </UiButton>
    </div>
  </div>
</template>
