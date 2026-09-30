<script setup lang="ts">
import { computed } from "vue";
import { icones } from "@/app/icons";
import type { ItemLancamento } from "@/api/modules/lancamentos";
import { useDate } from "@/composables/useDate";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";

/**
 * SPEC-UI §4.1 — `LancamentoLinha`: linha da tabela (desktop), card (mobile)
 * e linha compacta (Visão geral). Ações com `aria-label` obrigatório (A3) e
 * alvo ≥ 24×24 (A5). Nenhum shape é montado aqui — só `LancamentoLista` (contrato).
 *
 * Transferência (enum já existe no contrato desde o P0) fica sem ação de
 * edição no P0: a UI de transferência nasce no P1 (SPEC-UI §2.5).
 */
const props = withDefaults(
  defineProps<{
    item: ItemLancamento;
    variante?: "compacta" | "cartao" | "linha";
    ocupado?: boolean;
  }>(),
  { variante: "cartao", ocupado: false },
);

const emit = defineEmits<{
  pagar: [];
  desfazer: [];
  editar: [];
  excluir: [];
}>();

const { formatarBR, estaAtrasado } = useDate();

const ehEntrada = computed(() => props.item.tipo === "entrada");
const ehTransferencia = computed(() => props.item.tipo === "transferencia");

const statusVisivel = computed<"pago" | "pendente" | "atrasado">(() => {
  if (props.item.status === "pago") return "pago";
  return estaAtrasado(props.item.data, props.item.status) ? "atrasado" : "pendente";
});

const iconeTipo = computed(() => {
  if (props.item.tipo === "transferencia") return icones.desfazer;
  return ehEntrada.value ? icones.entradas : icones.saidas;
});

const meta = computed(
  () =>
    [props.item.categoria?.nome, props.item.conta?.nome, formatarBR(props.item.data)]
      .filter(Boolean)
      .join(" · "),
);

const rotuloAcaoPagamento = computed(() =>
  props.item.status === "pago" ? "Desfazer pagamento" : "Marcar como paga",
);

function aoClicarPagamento() {
  if (props.item.status === "pago") emit("desfazer");
  else emit("pagar");
}
</script>

<template>
  <!-- Linha da tabela desktop (§8-6: no mobile vira card) -->
  <tr v-if="variante === 'linha'" class="border-b border-zinc-200 last:border-0">
    <td class="px-5 py-4">
      <div class="flex min-w-0 items-center gap-3">
        <span
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          :class="ehEntrada ? 'bg-emerald-200' : 'bg-zinc-100'"
        >
          <component :is="iconeTipo" class="h-4 w-4" aria-hidden="true" />
        </span>
        <div class="min-w-0">
          <p class="truncate text-sm font-bold">{{ item.descricao }}</p>
          <p class="truncate text-[10px] text-zinc-600">{{ meta }}</p>
        </div>
      </div>
    </td>
    <td class="px-5 py-4 text-xs font-bold">{{ item.categoria?.nome }}</td>
    <td class="px-5 py-4 text-xs font-medium text-zinc-600">{{ item.conta?.nome }}</td>
    <td class="px-5 py-4 font-mono-num text-xs font-bold">{{ formatarBR(item.data) }}</td>
    <td class="px-5 py-4">
      <div class="flex flex-col items-end gap-1">
        <MoneyValue
          :centavos="item.valorCents"
          :tipo="item.tipo === 'entrada' ? 'entrada' : 'saida'"
        />
        <div class="flex items-center justify-end gap-1">
          <StatusBadge :status="statusVisivel" />
          <button
            type="button"
            class="rounded-md border border-zinc-950 bg-white p-2 transition hover:bg-emerald-100 disabled:opacity-50"
            :aria-label="`${rotuloAcaoPagamento}: ${item.descricao}`"
            :title="rotuloAcaoPagamento"
            :disabled="ocupado"
            @click="aoClicarPagamento"
          >
            <component
              :is="item.status === 'pago' ? icones.desfazer : icones.confirmar"
              class="h-3.5 w-3.5"
              aria-hidden="true"
            />
          </button>
          <button
            v-if="!ehTransferencia"
            type="button"
            class="rounded-md border border-zinc-950 bg-white p-2 transition hover:bg-amber-100 disabled:opacity-50"
            :aria-label="`Editar lançamento: ${item.descricao}`"
            title="Editar lançamento"
            :disabled="ocupado"
            @click="emit('editar')"
          >
            <component :is="icones.editar" class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="rounded-md border border-zinc-950 bg-white p-2 transition hover:bg-rose-100 disabled:opacity-50"
            :aria-label="`Excluir lançamento: ${item.descricao}`"
            title="Excluir lançamento"
            :disabled="ocupado"
            @click="emit('excluir')"
          >
            <component :is="icones.excluir" class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </td>
  </tr>

  <!-- Card mobile -->
  <div
    v-else-if="variante === 'cartao'"
    class="nb-chip rounded-xl bg-white p-3"
    :class="{ 'opacity-70': ocupado }"
  >
    <div class="flex items-center gap-3">
      <span
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
        :class="ehEntrada ? 'bg-emerald-200' : 'bg-zinc-100'"
      >
        <component :is="iconeTipo" class="h-4 w-4" aria-hidden="true" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="truncate text-xs font-bold">{{ item.descricao }}</p>
        <p class="mt-0.5 truncate text-[10px] font-medium text-zinc-600">{{ meta }}</p>
      </div>
      <div class="shrink-0 text-right">
        <MoneyValue
          :centavos="item.valorCents"
          :tipo="item.tipo === 'entrada' ? 'entrada' : 'saida'"
          class="text-xs font-bold"
        />
        <div class="mt-1"><StatusBadge :status="statusVisivel" /></div>
      </div>
    </div>
    <div class="mt-2 flex justify-end gap-1 border-t border-zinc-200 pt-2">
      <button
        type="button"
        class="rounded-md border border-zinc-950 bg-white p-2 transition hover:bg-emerald-100 disabled:opacity-50"
        :aria-label="`${rotuloAcaoPagamento}: ${item.descricao}`"
        :title="rotuloAcaoPagamento"
        :disabled="ocupado"
        @click="aoClicarPagamento"
      >
        <component
          :is="item.status === 'pago' ? icones.desfazer : icones.confirmar"
          class="h-3.5 w-3.5"
          aria-hidden="true"
        />
      </button>
      <button
        v-if="!ehTransferencia"
        type="button"
        class="rounded-md border border-zinc-950 bg-white p-2 transition hover:bg-amber-100 disabled:opacity-50"
        :aria-label="`Editar lançamento: ${item.descricao}`"
        title="Editar lançamento"
        :disabled="ocupado"
        @click="emit('editar')"
      >
        <component :is="icones.editar" class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="rounded-md border border-zinc-950 bg-white p-2 transition hover:bg-rose-100 disabled:opacity-50"
        :aria-label="`Excluir lançamento: ${item.descricao}`"
        title="Excluir lançamento"
        :disabled="ocupado"
        @click="emit('excluir')"
      >
        <component :is="icones.excluir" class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  </div>

  <!-- Linha compacta (Visão geral — últimos lançamentos) -->
  <div v-else class="flex items-center gap-3 border-b border-zinc-200 py-3 last:border-0">
    <span
      class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
      :class="ehEntrada ? 'bg-emerald-200' : 'bg-zinc-100'"
    >
      <component :is="iconeTipo" class="h-4 w-4" aria-hidden="true" />
    </span>
    <div class="min-w-0 flex-1">
      <p class="truncate text-xs font-bold">{{ item.descricao }}</p>
      <p class="mt-0.5 truncate text-[10px] font-medium text-zinc-600">{{ meta }}</p>
    </div>
    <div class="flex shrink-0 flex-col items-end gap-1">
      <MoneyValue
        :centavos="item.valorCents"
        :tipo="item.tipo === 'entrada' ? 'entrada' : 'saida'"
        class="text-xs font-bold"
      />
      <StatusBadge :status="statusVisivel" />
    </div>
  </div>
</template>
