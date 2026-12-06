<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import type { RadarResposta } from "@orcamento-familiar/contracts";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";
import { useMoney } from "@/composables/useMoney";

const props = defineProps<{
  radar: RadarResposta | null;
  carregando: boolean;
  erro: string | null;
  totalPendencias: number;
}>();

const emit = defineEmits<{
  atualizar: [];
  perguntar: [texto: string];
  navegar: [];
}>();

const router = useRouter();
const { formatar } = useMoney();
const { formatarBR, formatarCompetenciaBR } = useDate();

const expandido = ref(false);
const inicializado = ref(false);

const temItens = computed(() => props.totalPendencias > 0);

watch(
  () => [props.radar, props.totalPendencias] as const,
  ([r, total]) => {
    if (r && !inicializado.value) {
      expandido.value = total > 0;
      inicializado.value = true;
    }
  },
  { immediate: true },
);

function irPara(caminho: string) {
  emit("navegar");
  void router.push(caminho);
}
</script>

<template>
  <section
    aria-label="Radar financeiro"
    class="rounded-xl border-2 border-[#1f1f23] bg-white shadow-[2px_2px_0_0_#1f1f23]"
  >
    <div class="flex items-center justify-between gap-2 px-3 py-2">
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center gap-2 text-left"
        :aria-expanded="expandido"
        @click="expandido = !expandido"
      >
        <span class="text-xs font-bold uppercase tracking-wider text-zinc-900">
          Radar financeiro
        </span>
        <span
          v-if="totalPendencias > 0"
          class="inline-flex min-w-[20px] items-center justify-center rounded-full border border-zinc-900 bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950"
        >
          {{ totalPendencias }}
        </span>
        <span
          v-else-if="radar && !carregando"
          class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900"
        >
          Em dia
        </span>
        <component
          :is="expandido ? icones.abrirLista : icones.avancar"
          class="h-3.5 w-3.5 shrink-0 text-zinc-600"
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        class="rounded-lg border border-zinc-900/30 bg-[#faf7f0] p-1 text-zinc-800 transition hover:bg-[#f2ede1] disabled:opacity-50"
        :disabled="carregando"
        aria-label="Atualizar radar"
        title="Atualizar radar"
        @click="emit('atualizar')"
      >
        <component
          :is="icones.desfazer"
          class="h-3.5 w-3.5"
          :class="{ 'animate-spin': carregando }"
          aria-hidden="true"
        />
      </button>
    </div>

    <div v-if="expandido" class="border-t-2 border-dashed border-zinc-900/20 px-3 py-2.5">
      <p v-if="erro" class="text-xs font-medium text-rose-700" role="alert">
        {{ erro }}
      </p>

      <p v-else-if="carregando && !radar" class="text-xs text-zinc-600">
        Verificando pendências...
      </p>

      <p v-else-if="radar && !temItens" class="text-xs font-medium text-emerald-800">
        Tudo em dia! Nenhuma pendência encontrada no radar.
      </p>

      <div v-else-if="radar" class="max-h-52 space-y-2.5 overflow-y-auto pr-0.5 text-xs">
        <!-- 1. Atrasados -->
        <div v-if="radar.atrasados.length > 0" class="space-y-1">
          <p class="text-[11px] font-bold uppercase tracking-wide text-rose-800">
            Atrasados ({{ radar.atrasados.length }})
          </p>
          <div
            v-for="item in radar.atrasados"
            :key="`atr-${item.id}`"
            class="flex items-center justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1.5"
          >
            <div class="min-w-0">
              <p class="truncate font-bold text-zinc-900">{{ item.descricao }}</p>
              <p class="truncate text-[11px] text-zinc-600">
                {{ formatarBR(item.dataEfetiva) }} · {{ formatar(item.valorCents) }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                class="rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-900 hover:bg-[#fde68a]"
                @click="
                  emit(
                    'perguntar',
                    `Quero pagar o lançamento atrasado &quot;${item.descricao}&quot; (${formatar(item.valorCents)})`,
                  )
                "
              >
                Perguntar
              </button>
              <button
                type="button"
                class="rounded-md border border-zinc-900/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 hover:bg-zinc-100"
                @click="irPara('/lancamentos')"
              >
                Abrir
              </button>
            </div>
          </div>
        </div>

        <!-- 2. Vencendo em 7 dias -->
        <div v-if="radar.vencendoEm7Dias.length > 0" class="space-y-1">
          <p class="text-[11px] font-bold uppercase tracking-wide text-amber-800">
            Vencendo em 7 dias ({{ radar.vencendoEm7Dias.length }})
          </p>
          <div
            v-for="item in radar.vencendoEm7Dias"
            :key="`v7-${item.id}`"
            class="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5"
          >
            <div class="min-w-0">
              <p class="truncate font-bold text-zinc-900">{{ item.descricao }}</p>
              <p class="truncate text-[11px] text-zinc-600">
                {{ formatarBR(item.dataEfetiva) }} · {{ formatar(item.valorCents) }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                class="rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-900 hover:bg-[#fde68a]"
                @click="
                  emit(
                    'perguntar',
                    `Me ajude com o lançamento &quot;${item.descricao}&quot; que vence em ${formatarBR(item.dataEfetiva)}`,
                  )
                "
              >
                Perguntar
              </button>
              <button
                type="button"
                class="rounded-md border border-zinc-900/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 hover:bg-zinc-100"
                @click="irPara('/lancamentos')"
              >
                Abrir
              </button>
            </div>
          </div>
        </div>

        <!-- 3. Faturas fechadas não pagas -->
        <div v-if="radar.faturasFechadasNaoPagas.length > 0" class="space-y-1">
          <p class="text-[11px] font-bold uppercase tracking-wide text-purple-900">
            Faturas fechadas ({{ radar.faturasFechadasNaoPagas.length }})
          </p>
          <div
            v-for="fatura in radar.faturasFechadasNaoPagas"
            :key="`fat-${fatura.cartaoId}-${fatura.competencia}`"
            class="flex items-center justify-between gap-2 rounded-lg border border-purple-300 bg-purple-50 px-2 py-1.5"
          >
            <div class="min-w-0">
              <p class="truncate font-bold text-zinc-900">
                {{ fatura.cartaoNome }} · {{ formatarCompetenciaBR(fatura.competencia) }}
              </p>
              <p class="truncate text-[11px] text-zinc-600">
                {{ formatar(fatura.pendenteCents) }} ({{ fatura.qtdItensPendentes }}
                {{ fatura.qtdItensPendentes === 1 ? "item" : "itens" }})
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                class="rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-900 hover:bg-[#fde68a]"
                @click="
                  emit(
                    'perguntar',
                    `Quero pagar a fatura fechada do cartão ${fatura.cartaoNome} (${formatarCompetenciaBR(fatura.competencia)})`,
                  )
                "
              >
                Pagar
              </button>
              <button
                type="button"
                class="rounded-md border border-zinc-900/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 hover:bg-zinc-100"
                @click="irPara('/cartoes')"
              >
                Abrir
              </button>
            </div>
          </div>
        </div>

        <!-- 4. Importações faltantes -->
        <div v-if="radar.importacoesFaltantes.length > 0" class="space-y-1">
          <p class="text-[11px] font-bold uppercase tracking-wide text-zinc-700">
            Importações faltantes ({{ radar.importacoesFaltantes.length }})
          </p>
          <div
            v-for="imp in radar.importacoesFaltantes"
            :key="`imp-${imp.origemTipo}-${imp.origemId}-${imp.competencia}`"
            class="flex items-center justify-between gap-2 rounded-lg border border-zinc-300 bg-[#faf7f0] px-2 py-1.5"
          >
            <div class="min-w-0">
              <p class="truncate font-bold text-zinc-900">{{ imp.origemNome }}</p>
              <p class="truncate text-[11px] text-zinc-600">
                {{ imp.origemTipo === "cartao" ? "Fatura" : "Extrato" }} ·
                {{ formatarCompetenciaBR(imp.competencia) }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                class="rounded-md border border-zinc-900/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-800 hover:bg-zinc-100"
                @click="
                  irPara(imp.origemTipo === 'cartao' ? '/cartoes' : `/contas/${imp.origemId}/extrato`)
                "
              >
                Importar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
