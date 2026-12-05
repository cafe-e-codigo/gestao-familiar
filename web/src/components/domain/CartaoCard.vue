<script setup lang="ts">
import { computed } from "vue";
import { icones } from "@/app/icons";
import type { ItemCartao } from "@/api/modules/cartoes";
import { useDate } from "@/composables/useDate";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import UiButton from "@/components/ui/UiButton.vue";

const props = withDefaults(
  defineProps<{
    cartao: ItemCartao;
    selecionado?: boolean;
    tom?: "coral" | "lilac" | "mint";
  }>(),
  { selecionado: false, tom: "lilac" },
);

const emit = defineEmits<{
  selecionar: [];
  importar: [];
  editar: [];
  excluir: [];
}>();

const TONS: Record<string, string> = {
  coral: "bg-rose-100",
  lilac: "bg-violet-100",
  mint: "bg-emerald-100",
};

const BANDEIRAS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  elo: "Elo",
  amex: "Amex",
  hipercard: "Hipercard",
  loja: "Cartão de loja",
  outro: "Outro",
};

const { formatarCompetenciaBR } = useDate();

const rotuloFatura = computed(() =>
  props.cartao.faturaAtualCompetencia
    ? `Fatura · ${formatarCompetenciaBR(props.cartao.faturaAtualCompetencia)}`
    : "Fatura atual",
);

const badgeFatura = computed(() => {
  switch (props.cartao.faturaAtualStatus) {
    case "paga":
      return { texto: "Fatura paga", classes: "bg-[#a7f3d0] text-emerald-950" };
    case "fechada":
      return { texto: "Fatura fechada", classes: "bg-[#fde68a] text-amber-950" };
    case "aberta":
      return { texto: "Fatura aberta", classes: "bg-sky-100 text-sky-950" };
    case "vazia":
      return { texto: "Sem fatura", classes: "bg-white text-zinc-700" };
    default:
      return (props.cartao.faturaAtualCents ?? 0) > 0
        ? { texto: "Fatura atual", classes: "bg-sky-100 text-sky-950" }
        : { texto: "Sem fatura", classes: "bg-white text-zinc-700" };
  }
});

const valorFaturaExibido = computed(() =>
  props.cartao.faturaAtualStatus === "paga"
    ? (props.cartao.faturaAtualCents ?? 0)
    : (props.cartao.faturaAtualPendenteCents ?? props.cartao.faturaAtualCents ?? 0),
);

const percentualUso = computed(() => {
  if (props.cartao.limiteCents <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((props.cartao.limiteUtilizadoCents / props.cartao.limiteCents) * 100)));
});
</script>

<template>
  <article
    class="nb-panel grain sketch-hachure p-5 transition"
    :class="[TONS[tom], selecionado ? 'ring-3 ring-emerald-700 ring-offset-2' : '']"
  >
    <div class="mb-4 flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-[10px] font-bold uppercase tracking-[.16em] text-zinc-700">
          {{ BANDEIRAS[cartao.bandeira] ?? cartao.bandeira }} · •••• {{ cartao.ultimosDigitos }}
        </p>
        <p class="mt-0.5 truncate font-display text-2xl leading-tight">{{ cartao.nome }}</p>
      </div>
      <div class="flex shrink-0 gap-1">
        <button
          type="button"
          class="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-amber-100"
          :aria-label="`Editar cartão: ${cartao.nome}`"
          title="Editar cartão"
          @click="emit('editar')"
        >
          <component :is="icones.editar" class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="rounded-md border-2 border-zinc-900 bg-white p-2 transition hover:bg-rose-100"
          :aria-label="`Excluir cartão: ${cartao.nome}`"
          title="Excluir cartão"
          @click="emit('excluir')"
        >
          <component :is="icones.excluir" class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div class="flex items-center justify-between gap-2">
      <p class="text-[11px] font-bold uppercase tracking-[.13em] text-zinc-600">{{ rotuloFatura }}</p>
      <span class="nb-chip px-2 py-0.5 text-[10px] font-bold" :class="badgeFatura.classes">
        {{ badgeFatura.texto }}
      </span>
    </div>
    <div class="mt-1 flex items-baseline gap-2">
      <p class="font-mono-num text-2xl font-bold">
        <MoneyValue :centavos="valorFaturaExibido" />
      </p>
      <span
        v-if="cartao.faturaAtualStatus === 'paga'"
        class="text-[11px] font-bold text-emerald-800"
      >
        Quitada
      </span>
    </div>

    <div class="mt-4">
      <div class="mb-1 flex items-center justify-between text-[11px] font-bold text-zinc-700">
        <span>Limite utilizado ({{ percentualUso }}%)</span>
        <span class="font-mono-num"><MoneyValue :centavos="cartao.limiteCents" /></span>
      </div>
      <div class="h-3 w-full overflow-hidden rounded-lg border-2 border-zinc-900 bg-white">
        <div
          class="h-full transition-all"
          :class="percentualUso >= 85 ? 'bg-rose-400' : 'bg-emerald-300'"
          :style="{ width: `${percentualUso}%` }"
        />
      </div>
      <p class="mt-1.5 text-[11px] font-medium text-zinc-700">
        Disponível: <MoneyValue :centavos="cartao.limiteDisponivelCents" /> · Fecha dia
        {{ String(cartao.diaFechamento).padStart(2, "0") }}
      </p>
      <p class="mt-0.5 text-[10px] font-medium text-zinc-600">
        Conta padrão: {{ cartao.contaPagamentoNome }}
      </p>
    </div>

    <div class="mt-4 flex flex-wrap gap-2 border-t border-zinc-900/20 pt-3">
      <UiButton variante="dark" class="flex-1 text-xs" @click="emit('importar')">
        Importar fatura
      </UiButton>
      <UiButton variante="light" class="text-xs" @click="emit('selecionar')">
        {{ selecionado ? "Selecionado" : "Ver fatura" }}
      </UiButton>
    </div>
  </article>
</template>
