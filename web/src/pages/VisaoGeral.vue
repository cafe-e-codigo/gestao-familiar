<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { icones } from "@/app/icons";
import { useCompetencia } from "@/composables/useCompetencia";
import { useContas } from "@/composables/useContas";
import { useDate } from "@/composables/useDate";
import { useGraficosResumo } from "@/composables/useGraficosResumo";
import { useLancamentos } from "@/composables/useLancamentos";
import { useResumo } from "@/composables/useResumo";
import CompetenciaNav from "@/components/domain/CompetenciaNav.vue";
import GraficosVisaoGeral from "@/components/domain/GraficosVisaoGeral.vue";
import LancamentoLinha from "@/components/domain/LancamentoLinha.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import MetricCard from "@/components/ui/MetricCard.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import SectionTitle from "@/components/ui/SectionTitle.vue";
import UiPanel from "@/components/ui/UiPanel.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import UiSkeleton from "@/components/ui/UiSkeleton.vue";

/**
 * SPEC-PROD §3-P0-3 / SPEC-UI §4.2-1 — Visão geral:
 *  - 4 cards (G1) + alerta R1a `atrasadosGlobais` DENTRO do card de saldo;
 *  - últimos lançamentos (5) + próximos vencimentos top-3 (D4);
 *  - sem gráfico, sem sino, sem indicador de saúde;
 *  - `?m=` só escopa os cards (A3); lista nunca recebe competência em P0.
 */
const route = useRoute();
const router = useRouter();
const { formatarBR, formatarCompetenciaBR } = useDate();

/** `?m=` resolve na rota antes de qualquer chamada (§5.4) — só escopa os cards. */
const { m } = useCompetencia();

const {
  itens: listaContas,
  carregando: carregandoContas,
  erro: erroContas,
} = useContas();

const contasProntas = computed(
  () => !carregandoContas.value || listaContas.value.length > 0 || erroContas.value !== null,
);

const contaPrincipal = computed(
  () => listaContas.value.find((c) => c.principal) ?? listaContas.value[0] ?? null,
);

const valorSelectConta = computed<string>(() => {
  const bruto = route.query.conta;
  if (bruto === "todas") return "todas";
  if (typeof bruto === "string" && /^\d+$/.test(bruto)) {
    const id = Number(bruto);
    if (listaContas.value.some((c) => c.id === id)) return String(id);
  }
  return contaPrincipal.value ? String(contaPrincipal.value.id) : "todas";
});

const contaIdSelecionada = computed<number | undefined>(() => {
  if (valorSelectConta.value === "todas") return undefined;
  const id = Number(valorSelectConta.value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
});

const contaAtiva = computed(
  () => listaContas.value.find((c) => c.id === contaIdSelecionada.value) ?? null,
);

const opcoesContaVisao = computed(() => [
  ...listaContas.value.map((c) => ({
    valor: String(c.id),
    rotulo: c.principal ? `${c.nome} ★ (Principal)` : c.nome,
  })),
  { valor: "todas", rotulo: "Todas as contas (Consolidado)" },
]);

function selecionarConta(novoValor: string | number) {
  const valor = String(novoValor);
  void router.replace({
    query: {
      ...route.query,
      conta: valor,
    },
  });
}

const { dados: resumo, carregando, erro, carregar } = useResumo(
  m,
  contaIdSelecionada,
  contasProntas,
);
const {
  dados: graficos,
  carregando: carregandoGraficos,
  erro: erroGraficos,
  carregar: recarregarGraficos,
} = useGraficosResumo(m, contaIdSelecionada, contasProntas);

const {
  itens: ultimos,
  carregando: carregandoUltimos,
  erro: erroUltimos,
  carregar: recarregarUltimos,
} = useLancamentos({
  pageSize: 5,
  order: "data_desc",
  contaId: contaIdSelecionada,
  habilitado: contasProntas,
});

const {
  itens: proximos,
  carregando: carregandoProximos,
  erro: erroProximos,
  carregar: recarregarProximos,
} = useLancamentos({
  pageSize: 3,
  status: "pendente",
  order: "data_asc",
  contaId: contaIdSelecionada,
  habilitado: contasProntas,
});

const totalAtrasados = computed(() => resumo.value?.atrasadosGlobais.totalCents ?? 0);
const semDados = computed(() => !carregando.value && !erro.value && resumo.value === null);

function irParaLancamentos() {
  void router.push("/lancamentos");
}
</script>

<template>
  <div class="space-y-4 sm:space-y-6">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="min-w-0">
        <p class="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">Painel financeiro</p>
        <h2 class="font-display text-2xl leading-tight">Visão Geral</h2>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <div v-if="listaContas.length > 0" class="min-w-[220px]">
          <UiSelect
            id="visao-geral-conta"
            :model-value="valorSelectConta"
            :opcoes="opcoesContaVisao"
            aria-label="Filtrar visão geral por conta"
            @update:model-value="selecionarConta"
          />
        </div>
        <CompetenciaNav :m="m" />
      </div>
    </div>

    <!-- Erro de leitura (§7): mensagem + "Tentar novamente", sem tela branca -->
    <ErroEstado v-if="erro" :falha="erro" titulo="Não foi possível carregar o resumo" @tentar="carregar" />

    <!-- Skelêtone do próprio layout (§4.2-3) -->
    <div v-else-if="carregando || semDados" class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      <div
        v-for="n in 4"
        :key="n"
        class="nb-panel min-w-0 rounded-2xl bg-white p-4 sm:p-5"
        aria-hidden="true"
      >
        <div class="skeleton mb-6 h-4 w-28" />
        <div class="skeleton h-8 w-40" />
        <div class="skeleton mt-3 h-4 w-32" />
      </div>
      <span v-if="carregando" class="sr-only" role="status">Carregando resumo…</span>
    </div>

    <!-- §4.2-1 — os 4 números (G1) -->
    <div v-else-if="resumo" class="animate-rise grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      <MetricCard
        :rotulo="contaAtiva ? `Saldo · ${contaAtiva.nome}` : 'Saldo consolidado'"
        :icone="icones.saldo"
      >
        <template #valor><MoneyValue :centavos="resumo.saldo.disponivelCents" /></template>
        <p class="mt-2 text-xs font-medium text-zinc-600">
          Disponível (só pago) · Projetado do mês
          <MoneyValue :centavos="resumo.saldo.projetadoCents" />
        </p>
        <!-- R1a — alerta de atrasados dentro do card de saldo -->
        <p
          v-if="totalAtrasados > 0"
          class="mt-3 flex items-start gap-2 rounded-xl border-2 border-rose-300 bg-rose-100 px-3 py-2 text-xs font-bold text-rose-950"
          role="status"
        >
          <component
            :is="icones.alerta"
            class="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span class="min-w-0">
            <MoneyValue :centavos="totalAtrasados" /> atrasados desde
            {{ formatarCompetenciaBR(resumo.atrasadosGlobais.desde ?? "") }}
          </span>
        </p>
      </MetricCard>

      <MetricCard rotulo="Entradas" :icone="icones.entradas" tom="verde">
        <template #valor><MoneyValue :centavos="resumo.entradasCents" tipo="entrada" /></template>
        <p class="mt-2 text-xs font-medium text-zinc-600">Entradas do mês (pago + pendente)</p>
      </MetricCard>

      <MetricCard rotulo="Saídas" :icone="icones.saidas" tom="rose">
        <template #valor><MoneyValue :centavos="resumo.saidasCents" tipo="saida" /></template>
        <p class="mt-2 text-xs font-medium text-zinc-600">Saídas do mês (pago + pendente)</p>
      </MetricCard>

      <MetricCard rotulo="Margem livre" :icone="icones.margem" tom="ambar">
        <template #valor><MoneyValue :centavos="resumo.margemCents" /></template>
        <p class="mt-2 text-xs font-medium text-zinc-600">Entradas − saídas do mês</p>
      </MetricCard>
    </div>

    <GraficosVisaoGeral
      :dados="graficos"
      :carregando="carregandoGraficos"
      :erro="erroGraficos"
      @tentar="recarregarGraficos"
    />

    <div class="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
      <!-- Últimos lançamentos (5) -->
      <UiPanel class="p-4 sm:p-6">
        <SectionTitle eyebrow="Movimentação" titulo="Últimos lançamentos">
          <template #acao>
            <RouterLink
              to="/lancamentos"
              class="inline-flex items-center gap-1 rounded-md text-xs font-bold underline underline-offset-4 hover:text-emerald-700"
            >
              Ver todos
              <component :is="icones.avancar" class="h-4 w-4" aria-hidden="true" />
            </RouterLink>
          </template>
        </SectionTitle>

        <UiSkeleton v-if="carregandoUltimos" :linhas="5" />
        <ErroEstado
          v-else-if="erroUltimos"
          :falha="erroUltimos"
          titulo="Não foi possível carregar os lançamentos"
          @tentar="recarregarUltimos"
        />
        <EmptyState
          v-else-if="ultimos.length === 0"
          titulo="Nenhum lançamento encontrado."
          descricao="Assim que você registrar o primeiro, ele aparece aqui."
        />
        <ul v-else>
          <li v-for="item in ultimos" :key="item.id">
            <LancamentoLinha :item="item" variante="compacta" />
          </li>
        </ul>
      </UiPanel>

      <!-- Próximos vencimentos (D4 — top 3 pendentes) -->
      <UiPanel class="p-4 sm:p-6">
        <SectionTitle eyebrow="A vencer" titulo="Próximos vencimentos" />

        <UiSkeleton v-if="carregandoProximos" :linhas="3" />
        <ErroEstado
          v-else-if="erroProximos"
          :falha="erroProximos"
          titulo="Não foi possível carregar os vencimentos"
          @tentar="recarregarProximos"
        />
        <EmptyState
          v-else-if="proximos.length === 0"
          titulo="Nenhuma conta pendente."
          descricao="Tudo em dia por aqui."
        />
        <ul v-else>
          <li
            v-for="item in proximos"
            :key="item.id"
            class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-zinc-200 py-3 last:border-0 sm:flex-nowrap"
          >
            <span class="nb-chip order-1 shrink-0 rounded-lg bg-amber-100 px-2 py-1 font-mono-num text-[11px] font-bold">
              Venc. {{ formatarBR(item.dataVencimento ?? item.data) }}
            </span>
            <div class="order-3 min-w-0 basis-full sm:order-2 sm:basis-auto sm:flex-1">
              <p class="truncate text-xs font-bold">{{ item.descricao }}</p>
              <p class="mt-0.5 truncate text-[10px] font-medium text-zinc-600">
                {{ item.conta?.nome }}
                <span
                  v-if="item.data !== (item.dataVencimento ?? item.data)"
                  class="font-mono-num text-zinc-500"
                >
                  · Lanç. {{ formatarBR(item.data) }}
                </span>
              </p>
            </div>
            <MoneyValue
              :centavos="item.valorCents"
              :tipo="item.tipo === 'transferencia' ? 'neutro' : item.tipo"
              class="order-2 shrink-0 text-xs font-bold sm:order-3"
            />
          </li>
        </ul>
      </UiPanel>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-3 text-xs text-zinc-600">
      <button
        type="button"
        class="rounded-md px-3 py-2 font-bold underline underline-offset-4 hover:text-emerald-700"
        @click="irParaLancamentos"
      >
        Ver todos os lançamentos
      </button>
    </div>
  </div>
</template>
