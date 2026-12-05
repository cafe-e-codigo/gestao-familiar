<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { GraficosResumo } from "@orcamento-familiar/contracts";
import type { ErroApi } from "@/api/http";
import { useDate } from "@/composables/useDate";
import EmptyState from "@/components/ui/EmptyState.vue";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import SectionTitle from "@/components/ui/SectionTitle.vue";
import UiPanel from "@/components/ui/UiPanel.vue";
import UiSkeleton from "@/components/ui/UiSkeleton.vue";

const props = defineProps<{
  dados: GraficosResumo | null;
  carregando: boolean;
  erro: ErroApi | null;
}>();

const emit = defineEmits<{ tentar: [] }>();
const { formatarCompetenciaBR } = useDate();

const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
function rotuloCurtoMes(comp: string): string {
  const [ano, mes] = comp.split("-");
  const idx = Number(mes) - 1;
  return `${MESES_CURTOS[idx] ?? mes}/${ano.slice(2)}`;
}

/* ---------- 1. Evolução 6 meses ---------- */
const focoEvolucao = ref<string | null>(null);
watch(
  () => props.dados?.competencia,
  (comp) => {
    focoEvolucao.value = comp ?? null;
  },
  { immediate: true },
);

const pontoEmFoco = computed(() => {
  const lista = props.dados?.evolucaoMensal ?? [];
  return lista.find((p) => p.competencia === focoEvolucao.value) ?? lista[lista.length - 1] ?? null;
});

const topoEvolucaoCents = computed(() => {
  const lista = props.dados?.evolucaoMensal ?? [];
  const maxVal = Math.max(
    1,
    ...lista.flatMap((p) => [p.entradasCents, p.saidasCents]),
  );
  return maxVal;
});

const barrasEvolucao = computed(() => {
  const lista = props.dados?.evolucaoMensal ?? [];
  const topo = topoEvolucaoCents.value;
  const areaAltura = 128;
  return lista.map((p, idx) => {
    const xBase = 24 + idx * 72;
    const hEnt = p.entradasCents > 0 ? Math.max(4, Math.round((p.entradasCents / topo) * areaAltura)) : 0;
    const hSai = p.saidasCents > 0 ? Math.max(4, Math.round((p.saidasCents / topo) * areaAltura)) : 0;
    return {
      ...p,
      xBase,
      yEnt: 140 - hEnt,
      hEnt,
      ySai: 140 - hSai,
      hSai,
      rotulo: rotuloCurtoMes(p.competencia),
    };
  });
});

/* ---------- 2. Gastos por categoria ---------- */
const CORES_CAT = [
  "bg-[#fda4af]",
  "bg-[#fde68a]",
  "bg-[#e9d5ff]",
  "bg-[#bae6fd]",
  "bg-[#a7f3d0]",
  "bg-[#fed7aa]",
  "bg-zinc-200",
];

const categoriasExibidas = computed(() => {
  const lista = props.dados?.gastosPorCategoria ?? [];
  if (lista.length <= 6) return lista;
  const top = lista.slice(0, 5);
  const resto = lista.slice(5);
  const totalResto = resto.reduce((s, c) => s + c.totalCents, 0);
  const pctResto = Math.round(resto.reduce((s, c) => s + c.percentual, 0) * 10) / 10;
  return [
    ...top,
    {
      categoriaId: -1,
      categoriaNome: `Demais (${resto.length})`,
      totalCents: totalResto,
      percentual: pctResto,
    },
  ];
});

const maiorCatCents = computed(() =>
  Math.max(1, ...categoriasExibidas.value.map((c) => c.totalCents)),
);

/* ---------- 3. Comprometimento futuro (6 meses) ---------- */
const focoFuturo = ref<string | null>(null);
watch(
  () => props.dados?.comprometimentoFuturo,
  (lista) => {
    if (!lista || lista.length === 0) {
      focoFuturo.value = null;
      return;
    }
    const comValor = lista.find((m) => m.totalCents > 0) ?? lista[0];
    focoFuturo.value = comValor.competencia;
  },
  { immediate: true },
);

const futuroEmFoco = computed(() => {
  const lista = props.dados?.comprometimentoFuturo ?? [];
  return lista.find((m) => m.competencia === focoFuturo.value) ?? lista[0] ?? null;
});

const totalFuturo6MesesCents = computed(() =>
  (props.dados?.comprometimentoFuturo ?? []).reduce((s, m) => s + m.totalCents, 0),
);

const barrasFuturo = computed(() => {
  const lista = props.dados?.comprometimentoFuturo ?? [];
  const topo = Math.max(1, ...lista.map((m) => m.totalCents));
  const areaAltura = 112;
  return lista.map((m, idx) => {
    const xBase = 24 + idx * 72;
    const hPend =
      m.pendentesLancadosCents > 0
        ? Math.max(4, Math.round((m.pendentesLancadosCents / topo) * areaAltura))
        : 0;
    const hParc =
      m.parcelasCartaoCents > 0
        ? Math.max(4, Math.round((m.parcelasCartaoCents / topo) * areaAltura))
        : 0;
    const yPend = 124 - hPend;
    const yParc = yPend - hParc;
    return {
      ...m,
      xBase,
      hPend,
      yPend,
      hParc,
      yParc,
      rotulo: rotuloCurtoMes(m.competencia),
    };
  });
});
</script>

<template>
  <ErroEstado
    v-if="erro"
    :falha="erro"
    titulo="Não foi possível carregar os gráficos"
    @tentar="emit('tentar')"
  />

  <div v-else-if="carregando && !dados" class="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-12">
    <UiPanel class="p-4 sm:p-6 xl:col-span-7"><UiSkeleton :linhas="5" /></UiPanel>
    <UiPanel class="p-4 sm:p-6 xl:col-span-5"><UiSkeleton :linhas="5" /></UiPanel>
  </div>

  <div v-else-if="dados" class="space-y-4 sm:space-y-6">
    <div class="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-12">
      <!-- 1. Evolução dos últimos 6 meses -->
      <UiPanel class="p-4 sm:p-6 xl:col-span-7">
        <SectionTitle eyebrow="Tendência (6 meses)" titulo="Entradas × Saídas">
          <template #acao>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-zinc-700">
              <span class="inline-flex items-center gap-1">
                <span class="h-3 w-3 rounded border border-zinc-900 bg-[#a7f3d0]" /> Entradas
              </span>
              <span class="inline-flex items-center gap-1">
                <span class="h-3 w-3 rounded border border-zinc-900 bg-[#fda4af]" /> Saídas
              </span>
            </div>
          </template>
        </SectionTitle>

        <div class="mt-2 w-full overflow-hidden">
          <svg
            viewBox="0 0 456 172"
            class="block h-auto w-full sm:h-44"
            role="img"
            aria-label="Gráfico de evolução mensal de entradas e saídas dos últimos 6 meses"
          >
            <line x1="10" y1="140" x2="446" y2="140" stroke="#18181b" stroke-width="2" />
            <line x1="10" y1="76" x2="446" y2="76" stroke="#e4e4e7" stroke-dasharray="4 4" />
            <line x1="10" y1="12" x2="446" y2="12" stroke="#e4e4e7" stroke-dasharray="4 4" />

            <g
              v-for="b in barrasEvolucao"
              :key="b.competencia"
              class="cursor-pointer"
              @mouseenter="focoEvolucao = b.competencia"
              @click="focoEvolucao = b.competencia"
            >
              <rect
                :x="b.xBase - 8"
                y="8"
                width="64"
                height="132"
                rx="6"
                :fill="focoEvolucao === b.competencia ? '#faf7f0' : 'transparent'"
              />
              <rect
                v-if="b.hEnt > 0"
                :x="b.xBase"
                :y="b.yEnt"
                width="22"
                :height="b.hEnt"
                rx="4"
                fill="#a7f3d0"
                stroke="#18181b"
                stroke-width="2"
              />
              <rect
                v-if="b.hSai > 0"
                :x="b.xBase + 26"
                :y="b.ySai"
                width="22"
                :height="b.hSai"
                rx="4"
                fill="#fda4af"
                stroke="#18181b"
                stroke-width="2"
              />
              <text
                :x="b.xBase + 24"
                y="160"
                text-anchor="middle"
                class="fill-zinc-700 text-[12px] font-bold"
                :class="{ 'fill-zinc-950 underline': focoEvolucao === b.competencia }"
              >
                {{ b.rotulo }}
              </text>
            </g>
          </svg>
        </div>

        <div
          v-if="pontoEmFoco"
          class="mt-3 flex flex-col gap-2 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3 py-2.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-3.5 sm:py-2"
        >
          <span class="font-bold text-zinc-900">{{ formatarCompetenciaBR(pontoEmFoco.competencia) }}</span>
          <div class="grid grid-cols-1 gap-1 font-bold sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            <span class="flex items-center justify-between gap-2 sm:inline">
              <span>Entradas:</span>
              <MoneyValue :centavos="pontoEmFoco.entradasCents" tipo="entrada" />
            </span>
            <span class="flex items-center justify-between gap-2 sm:inline">
              <span>Saídas:</span>
              <MoneyValue :centavos="pontoEmFoco.saidasCents" tipo="saida" />
            </span>
            <span class="flex items-center justify-between gap-2 sm:inline">
              <span>Margem:</span>
              <MoneyValue :centavos="pontoEmFoco.margemCents" />
            </span>
          </div>
        </div>
      </UiPanel>

      <!-- 2. Gastos por categoria no mês -->
      <UiPanel class="p-4 sm:p-6 xl:col-span-5">
        <SectionTitle
          :eyebrow="`Saídas · ${formatarCompetenciaBR(dados.competencia)}`"
          titulo="Gastos por categoria"
        />

        <EmptyState
          v-if="categoriasExibidas.length === 0"
          titulo="Sem saídas neste mês."
          descricao="Quando houver despesas ou faturas nesta competência, o ranking aparece aqui."
        />

        <div v-else class="mt-2 space-y-3">
          <div
            v-for="(cat, idx) in categoriasExibidas"
            :key="cat.categoriaId"
            class="space-y-1"
          >
            <div class="flex min-w-0 items-center justify-between gap-2 text-xs font-bold">
              <span class="min-w-0 truncate text-zinc-900">{{ cat.categoriaNome }}</span>
              <span class="shrink-0 font-mono-num text-zinc-800">
                <MoneyValue :centavos="cat.totalCents" />
                <span class="ml-1 text-[11px] font-medium text-zinc-600">({{ cat.percentual }}%)</span>
              </span>
            </div>
            <div class="h-3.5 w-full overflow-hidden rounded-md border border-zinc-900 bg-[#faf7f0]">
              <div
                class="h-full border-r border-zinc-900 transition-all"
                :class="CORES_CAT[idx % CORES_CAT.length]"
                :style="{ width: `${Math.max(4, Math.round((cat.totalCents / maiorCatCents) * 100))}%` }"
              />
            </div>
          </div>
        </div>
      </UiPanel>
    </div>

    <!-- 3. Comprometimento futuro (próximos 6 meses) -->
    <UiPanel class="p-4 sm:p-6">
      <SectionTitle
        eyebrow="Planejamento (próximos 6 meses)"
        titulo="Comprometimento futuro"
      >
        <template #acao>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-bold text-zinc-700">
            <span class="inline-flex items-center gap-1">
              <span class="h-3 w-3 rounded border border-zinc-900 bg-[#e9d5ff]" /> Parcelas cartão
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="h-3 w-3 rounded border border-zinc-900 bg-[#fde68a]" /> Pendentes lançados
            </span>
            <span class="rounded-md border border-zinc-900 bg-white px-2 py-0.5 text-zinc-950">
              Total 6 meses: <MoneyValue :centavos="totalFuturo6MesesCents" />
            </span>
          </div>
        </template>
      </SectionTitle>

      <EmptyState
        v-if="totalFuturo6MesesCents === 0"
        titulo="Nenhum valor comprometido nos próximos 6 meses."
        descricao="Parcelas futuras de cartão e despesas pendentes aparecerão aqui."
      />

      <div v-else>
        <div class="mt-2 w-full overflow-hidden">
          <svg
            viewBox="0 0 456 160"
            class="block h-auto w-full sm:h-40"
            role="img"
            aria-label="Gráfico de comprometimento futuro dos próximos 6 meses"
          >
            <line x1="10" y1="124" x2="446" y2="124" stroke="#18181b" stroke-width="2" />
            <line x1="10" y1="68" x2="446" y2="68" stroke="#e4e4e7" stroke-dasharray="4 4" />
            <line x1="10" y1="12" x2="446" y2="12" stroke="#e4e4e7" stroke-dasharray="4 4" />

            <g
              v-for="b in barrasFuturo"
              :key="b.competencia"
              class="cursor-pointer"
              @mouseenter="focoFuturo = b.competencia"
              @click="focoFuturo = b.competencia"
            >
              <rect
                :x="b.xBase - 8"
                y="8"
                width="64"
                height="116"
                rx="6"
                :fill="focoFuturo === b.competencia ? '#faf7f0' : 'transparent'"
              />
              <rect
                v-if="b.hPend > 0"
                :x="b.xBase"
                :y="b.yPend"
                width="48"
                :height="b.hPend"
                rx="3"
                fill="#fde68a"
                stroke="#18181b"
                stroke-width="2"
              />
              <rect
                v-if="b.hParc > 0"
                :x="b.xBase"
                :y="b.yParc"
                width="48"
                :height="b.hParc"
                rx="3"
                fill="#e9d5ff"
                stroke="#18181b"
                stroke-width="2"
              />
              <text
                :x="b.xBase + 24"
                y="146"
                text-anchor="middle"
                class="fill-zinc-700 text-[12px] font-bold"
                :class="{ 'fill-zinc-950 underline': focoFuturo === b.competencia }"
              >
                {{ b.rotulo }}
              </text>
            </g>
          </svg>
        </div>

        <div
          v-if="futuroEmFoco"
          class="mt-3 flex flex-col gap-2 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3 py-2.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-3.5 sm:py-2"
        >
          <span class="font-bold text-zinc-900">{{ formatarCompetenciaBR(futuroEmFoco.competencia) }}</span>
          <div class="grid grid-cols-1 gap-1 font-bold sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            <span class="flex items-center justify-between gap-2 text-purple-950 sm:inline">
              <span>Parcelas cartão ({{ futuroEmFoco.qtdParcelas }}):</span>
              <MoneyValue :centavos="futuroEmFoco.parcelasCartaoCents" />
            </span>
            <span class="flex items-center justify-between gap-2 text-amber-950 sm:inline">
              <span>Pendentes lançados:</span>
              <MoneyValue :centavos="futuroEmFoco.pendentesLancadosCents" />
            </span>
            <span class="flex items-center justify-between gap-2 sm:inline">
              <span>Total:</span>
              <MoneyValue :centavos="futuroEmFoco.totalCents" tipo="saida" />
            </span>
          </div>
        </div>
      </div>
    </UiPanel>
  </div>
</template>
