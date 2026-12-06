<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { icones } from "@/app/icons";
import type { ItemConta } from "@/api/modules/contas";
import MoneyValue from "@/components/ui/MoneyValue.vue";

/**
 * SPEC-UI §4.1 / §2.5 — `ContaCard`: tons coral/lilac/mint do referencial,
 * saldo DISPONÍVEL e PROJETADO lado a lado (§2.1: bases nunca se misturam).
 * Ações são botões reais com `aria-label` (A3), nunca círculo decorativo.
 */
const props = withDefaults(
  defineProps<{ conta: ItemConta; tom?: "coral" | "lilac" | "mint" }>(),
  { tom: "mint" },
);

const emit = defineEmits<{ editar: []; excluir: [] }>();

const TONS: Record<string, string> = {
  coral: "bg-rose-100",
  lilac: "bg-violet-100",
  mint: "bg-emerald-100",
};

const TIPOS: Record<string, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  cartao: "Cartão",
  dinheiro: "Dinheiro físico",
};

const rotuloTipo = computed(() => TIPOS[props.conta.tipo] ?? props.conta.tipo);
const deslocamento = computed(() => props.conta.saldoProjetadoCents - props.conta.saldoDisponivelCents);
</script>

<template>
  <article class="nb-panel grain sketch-hachure p-5" :class="TONS[props.tom]">
    <div class="mb-5 flex items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <p class="truncate font-display text-2xl leading-tight">{{ conta.nome }}</p>
          <span
            v-if="conta.principal"
            class="rounded-md border border-zinc-950 bg-[#fde68a] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[.12em] text-zinc-950"
          >
            Principal
          </span>
        </div>
        <p class="mt-0.5 text-[11px] font-bold uppercase tracking-[.13em] text-zinc-600">
          {{ rotuloTipo }}
        </p>
      </div>
      <div class="flex shrink-0 gap-1">
        <button
          type="button"
          class="rounded-md border-2 border-zinc-950 bg-white p-2 transition hover:bg-amber-100"
          :aria-label="`Editar conta: ${conta.nome}`"
          title="Editar conta"
          @click="emit('editar')"
        >
          <component :is="icones.editar" class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="rounded-md border-2 border-zinc-950 bg-white p-2 transition hover:bg-rose-100"
          :aria-label="`Excluir conta: ${conta.nome}`"
          title="Excluir conta"
          @click="emit('excluir')"
        >
          <component :is="icones.excluir" class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <p class="text-[11px] font-bold uppercase tracking-[.13em] text-zinc-600">Disponível (só pago)</p>
    <p class="mt-1 font-mono-num text-2xl font-bold">
      <MoneyValue :centavos="conta.saldoDisponivelCents" />
    </p>

    <p class="mt-4 text-[11px] font-bold uppercase tracking-[.13em] text-zinc-600">
      Projetado (pago + pendente)
    </p>
    <p class="mt-1 font-mono-num text-base font-bold">
      <MoneyValue :centavos="conta.saldoProjetadoCents" />
    </p>

    <div class="mt-3 flex flex-wrap items-end justify-between gap-2 border-t border-zinc-950/20 pt-3">
      <div class="space-y-1 text-[11px] font-medium text-zinc-600">
        <p>
          A vencer (pendente):
          <MoneyValue :centavos="deslocamento" />
        </p>
        <p>
          Saldo inicial:
          <MoneyValue :centavos="conta.saldoInicialCents" />
        </p>
      </div>
      <RouterLink
        :to="`/contas/${conta.id}/extrato`"
        class="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-950 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-950 shadow-[2px_2px_0_#1f1f23] transition hover:bg-[#fde68a]"
      >
        <component :is="icones.extrato" class="h-3.5 w-3.5" aria-hidden="true" />
        Ver extrato
      </RouterLink>
    </div>
  </article>
</template>
