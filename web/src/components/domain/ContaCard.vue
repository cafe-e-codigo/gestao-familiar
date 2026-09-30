<script setup lang="ts">
import { computed } from "vue";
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
  <article class="nb-panel grain rounded-2xl p-5" :class="TONS[props.tom]">
    <div class="mb-5 flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="truncate font-display text-lg font-bold">{{ conta.nome }}</p>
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

    <p class="mt-3 border-t border-zinc-950/20 pt-3 text-[11px] font-medium text-zinc-600">
      A vencer (pendente):
      <MoneyValue :centavos="deslocamento" />
    </p>
  </article>
</template>
