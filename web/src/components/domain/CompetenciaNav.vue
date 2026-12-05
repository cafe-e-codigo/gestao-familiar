<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";

const props = defineProps<{ m: string }>();
const rota = useRoute();
const router = useRouter();
const { formatarCompetenciaBR } = useDate();

function deslocarMes(delta: number) {
  const [ano, mes] = props.m.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1 + delta, 1));
  const proximoAno = data.getUTCFullYear();
  if (proximoAno < 2000 || proximoAno > 2099) return;
  const novoM = `${proximoAno}-${String(data.getUTCMonth() + 1).padStart(2, "0")}`;
  void router.push({ path: rota.path, query: { ...rota.query, m: novoM } });
}
</script>

<template>
  <div
    class="nb-chip flex w-full items-center justify-between gap-1 rounded-xl bg-white px-2 py-1 sm:inline-flex sm:w-auto sm:justify-start"
    role="group"
    aria-label="Selecionar competência"
  >
    <button
      type="button"
      class="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-2 transition hover:bg-zinc-100 sm:min-h-0 sm:min-w-0 sm:p-1.5"
      aria-label="Mês anterior"
      title="Mês anterior"
      @click="deslocarMes(-1)"
    >
      <component :is="icones.voltar" class="h-4 w-4" aria-hidden="true" />
    </button>
    <span class="min-w-[4.75rem] text-center font-mono-num text-xs font-bold">
      {{ formatarCompetenciaBR(m) }}
    </span>
    <button
      type="button"
      class="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-2 transition hover:bg-zinc-100 sm:min-h-0 sm:min-w-0 sm:p-1.5"
      aria-label="Próximo mês"
      title="Próximo mês"
      @click="deslocarMes(1)"
    >
      <component :is="icones.avancar" class="h-4 w-4" aria-hidden="true" />
    </button>
  </div>
</template>
