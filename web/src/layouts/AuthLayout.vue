<script setup lang="ts">
import { RouterView } from "vue-router";
import ToastLive from "@/components/ui/ToastLive.vue";

/**
 * SPEC-UI §2.5 — moldura de /login: cartão central com `paper-grid`,
 * marca no topo, página em `<RouterView>` (rota aninhada do Vue Router).
 */
</script>

<template>
  <div class="paper-grid flex min-h-screen flex-col bg-background">
    <a href="#conteudo" class="skip-link">Pular para o conteúdo</a>

    <header class="px-6 py-8">
      <p class="font-display text-xl font-bold leading-tight">Orçamento Familiar</p>
      <p class="mt-1 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
        Workspace · MVP
      </p>
    </header>

    <main id="conteudo" class="flex flex-1 items-center justify-center px-4 pb-20" tabindex="-1">
      <div class="w-full max-w-md"><RouterView /></div>
    </main>

    <ToastLive />
  </div>
</template>
