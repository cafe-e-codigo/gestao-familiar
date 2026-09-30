<script setup lang="ts">
import { watch } from "vue";
import { RouterView } from "vue-router";
import { useCatalogosStore } from "@/stores/catalogos";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useSessaoStore } from "@/stores/session";

/**
 * INV-UI-1 (SPEC-UI §5.3): mutação → re-fetch do servidor, nunca replay
 * manual. Este é o único ponto que re-consulta os CATÁLOGOS (categorias e
 * contas alimentam os `<select>`); lista, resumo e saldos re-consultam nos
 * próprios composables (`useLancamentos`, `useResumo`, `useContas`).
 */
const sessao = useSessaoStore();
const catalogos = useCatalogosStore();
const invalidacao = useInvalidacaoStore();

watch(
  () => invalidacao.token,
  (token) => {
    if (token > 0 && sessao.autenticado) void catalogos.carregar();
  },
);
</script>

<template>
  <!-- Boot: skelêtone do próprio layout (§4.2-3), nunca spinner central -->
  <div
    v-if="sessao.inicializando"
    class="paper-grid flex min-h-screen items-center justify-center bg-background"
  >
    <div class="w-full max-w-md space-y-3 px-6">
      <span class="sr-only" role="status">Carregando…</span>
      <div aria-hidden="true" class="skeleton h-6 w-44" />
      <div aria-hidden="true" class="skeleton h-40 w-full" />
    </div>
  </div>
  <RouterView v-else />
</template>
