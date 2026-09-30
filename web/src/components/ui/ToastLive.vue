<script setup lang="ts">
import { useToastStore, type TomToast } from "@/stores/toast";

/**
 * SPEC-UI §4.1 / §6 A9 — `ToastLive`: `role="status"` + `aria-live="polite"`,
 * nunca rouba foco. Erros de formulário são inline, nunca só toast (§7).
 */
const toast = useToastStore();

const TONS: Record<TomToast, string> = {
  sucesso: "bg-emerald-300 text-emerald-950",
  erro: "bg-rose-300 text-rose-950",
  info: "bg-zinc-950 text-white",
};
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:items-end lg:bottom-6"
    role="status"
    aria-live="polite"
  >
    <div
      v-for="mensagem in toast.mensagens"
      :key="mensagem.id"
      class="nb-chip pointer-events-auto max-w-sm rounded-xl px-4 py-3 text-xs font-bold"
      :class="TONS[mensagem.tom]"
    >
      {{ mensagem.texto }}
      <button
        type="button"
        class="ml-2 rounded underline underline-offset-2"
        :aria-label="`Fechar aviso: ${mensagem.texto}`"
        @click="toast.apagar(mensagem.id)"
      >
        ×
      </button>
    </div>
  </div>
</template>
