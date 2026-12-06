<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import type { AcaoPropostaHitl, PropostaHitl, StatusPropostaHitl } from "@orcamento-familiar/contracts";
import { icones } from "@/app/icons";

const props = defineProps<{
  proposta: PropostaHitl;
  processando: boolean;
}>();

const emit = defineEmits<{
  confirmar: [id: number];
  cancelar: [id: number];
}>();

const agoraMs = ref(Date.now());
let timer: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  timer = setInterval(() => {
    agoraMs.value = Date.now();
  }, 1000);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});

const segundosRestantes = computed(() => {
  const expiraMs = Date.parse(props.proposta.expiraEm);
  if (!Number.isFinite(expiraMs)) return 0;
  return Math.max(0, Math.floor((expiraMs - agoraMs.value) / 1000));
});

const expiradaLocal = computed(
  () => props.proposta.status === "expirada" || (props.proposta.status === "pendente" && segundosRestantes.value <= 0),
);

const contadorFormatado = computed(() => {
  const total = segundosRestantes.value;
  const min = String(Math.floor(total / 60)).padStart(2, "0");
  const seg = String(total % 60).padStart(2, "0");
  return `${min}:${seg}`;
});

const ROTULO_ACAO: Record<AcaoPropostaHitl, string> = {
  criar_lancamento: "Criar lançamento",
  pagar_lancamento: "Pagar lançamento",
  pagar_fatura: "Pagar fatura",
};

const ROTULO_STATUS: Record<StatusPropostaHitl, string> = {
  pendente: "Aguardando confirmação",
  confirmada: "Confirmada",
  cancelada: "Cancelada",
  expirada: "Expirada",
  falhou: "Falhou",
};

const podeAgir = computed(() => props.proposta.status === "pendente" && !expiradaLocal.value);
</script>

<template>
  <article
    class="rounded-xl border-2 p-3 shadow-[2px_2px_0_0_#18181b]"
    :class="
      proposta.destaqueAtencao
        ? 'border-amber-900 bg-amber-50'
        : 'border-zinc-900 bg-white'
    "
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-1.5">
        <span
          class="rounded-md border border-zinc-900 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
          :class="proposta.destaqueAtencao ? 'bg-amber-300 text-zinc-950' : 'bg-[#e9d5ff] text-purple-950'"
        >
          {{ ROTULO_ACAO[proposta.acao] }}
        </span>
        <span
          v-if="proposta.destaqueAtencao"
          class="inline-flex items-center gap-1 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-900"
        >
          <component :is="icones.alerta" class="h-3 w-3" aria-hidden="true" />
          Atenção reforçada
        </span>
      </div>

      <span
        v-if="podeAgir"
        class="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold"
        :class="segundosRestantes <= 60 ? 'text-rose-700' : 'text-zinc-700'"
        title="Tempo restante para confirmar"
      >
        <component :is="icones.relogio" class="h-3.5 w-3.5" aria-hidden="true" />
        {{ contadorFormatado }}
      </span>
      <span
        v-else
        class="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
        :class="{
          'bg-emerald-100 text-emerald-900': proposta.status === 'confirmada',
          'bg-zinc-200 text-zinc-700': proposta.status === 'cancelada',
          'bg-rose-100 text-rose-900': expiradaLocal || proposta.status === 'falhou',
        }"
      >
        {{ expiradaLocal ? "Expirada" : ROTULO_STATUS[proposta.status] }}
      </span>
    </div>

    <p class="mt-2 whitespace-pre-line text-xs font-semibold leading-relaxed text-zinc-900">
      {{ proposta.resumoLegivel }}
    </p>

    <div v-if="podeAgir" class="mt-3 flex items-center gap-2">
      <button
        type="button"
        class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#a7f3d0] px-3 py-1.5 text-xs font-bold text-emerald-950 shadow-[2px_2px_0_0_#18181b] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="processando"
        @click="emit('confirmar', proposta.id)"
      >
        <component :is="icones.confirmar" class="h-3.5 w-3.5" aria-hidden="true" />
        {{ processando ? "Confirmando..." : "Confirmar" }}
      </button>
      <button
        type="button"
        class="inline-flex items-center justify-center rounded-lg border-2 border-zinc-900 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="processando"
        @click="emit('cancelar', proposta.id)"
      >
        Cancelar
      </button>
    </div>
  </article>
</template>
