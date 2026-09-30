<script setup lang="ts">
import { useRouter } from "vue-router";
import { icones } from "@/app/icons";
import EmptyState from "@/components/ui/EmptyState.vue";
import UiButton from "@/components/ui/UiButton.vue";

/** SPEC-UI §4.2-3 — estado vazio/404 de rota inexistente. */
const router = useRouter();

function irParaInicio() {
  void router.replace("/visao-geral");
}
</script>

<template>
  <div class="nb-panel rounded-2xl bg-white">
    <EmptyState
      titulo="Página não encontrada."
      descricao="Este endereço não existe no P0. Volte para a visão geral."
      :icone="icones.visaoGeral"
    >
      <div class="mt-4">
        <UiButton variante="dark" @click="irParaInicio">Ir para Visão geral</UiButton>
      </div>
    </EmptyState>
  </div>
</template>
