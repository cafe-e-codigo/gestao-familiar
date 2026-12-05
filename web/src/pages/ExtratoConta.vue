<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { icones } from "@/app/icons";
import type {
  FormatoExportacaoExtrato,
  MovimentoExtratoDto,
  StatusExtrato,
  TipoLancamento,
} from "@/api/modules/contas";
import { useCatalogosStore } from "@/stores/catalogos";
import { useContas } from "@/composables/useContas";
import { useDate } from "@/composables/useDate";
import { useExtratoConta } from "@/composables/useExtratoConta";
import ImportarExtratoModal from "@/components/domain/ImportarExtratoModal.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import MetricCard from "@/components/ui/MetricCard.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiField from "@/components/ui/UiField.vue";
import UiInput from "@/components/ui/UiInput.vue";
import UiPanel from "@/components/ui/UiPanel.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import UiSkeleton from "@/components/ui/UiSkeleton.vue";

const rota = useRoute();
const router = useRouter();
const catalogos = useCatalogosStore();
const { formatarBR, formatarCompetenciaBR } = useDate();
const { itens: listaContas } = useContas();

const contaId = computed(() => {
  const id = Number(rota.params.id);
  return Number.isInteger(id) && id > 0 ? id : 0;
});

const contaAtual = computed(
  () => listaContas.value.find((c) => c.id === contaId.value) ?? null,
);

const {
  modo,
  m,
  dataInicio,
  dataFim,
  status,
  tipo,
  dados,
  carregando,
  erro,
  periodoValido,
  exportandoFormato,
  carregar,
  exportar,
  deslocarMes,
  aplicarAtalhoDias,
  aplicarAnoAtual,
} = useExtratoConta(contaId);

const opcoesContas = computed(() =>
  listaContas.value.map((c) => ({ valor: c.id, rotulo: c.nome })),
);

function trocarConta(novoId: string | number) {
  const id = Number(novoId);
  if (!Number.isInteger(id) || id <= 0 || id === contaId.value) return;
  void router.push(`/contas/${id}/extrato`);
}

const menuExportarAberto = ref(false);
const modalImportarAberto = ref(false);

const FORMATOS: readonly {
  id: FormatoExportacaoExtrato;
  rotulo: string;
  detalhe: string;
  destaque?: boolean;
}[] = [
  { id: "ofx", rotulo: "OFX (.ofx)", detalhe: "Padrão bancário recomendado", destaque: true },
  { id: "xlsx", rotulo: "Excel (.xlsx)", detalhe: "Planilha formatada" },
  { id: "csv", rotulo: "CSV (.csv)", detalhe: "Texto separado por ;" },
  { id: "pdf", rotulo: "PDF (.pdf)", detalhe: "Pronto para imprimir" },
];

const OPCOES_STATUS: readonly { id: StatusExtrato; rotulo: string }[] = [
  { id: "todos", rotulo: "Todos" },
  { id: "pago", rotulo: "Efetivados" },
  { id: "pendente", rotulo: "Pendentes" },
];

const OPCOES_TIPO: readonly { id: TipoLancamento | ""; rotulo: string }[] = [
  { id: "", rotulo: "Todos" },
  { id: "entrada", rotulo: "Entradas" },
  { id: "saida", rotulo: "Saídas" },
];

const gruposPorDia = computed(() => {
  const lista = dados.value?.movimentos ?? [];
  const mapa = new Map<string, MovimentoExtratoDto[]>();
  for (const mov of lista) {
    const bucket = mapa.get(mov.dataEfetiva);
    if (bucket) bucket.push(mov);
    else mapa.set(mov.dataEfetiva, [mov]);
  }
  return Array.from(mapa.entries()).map(([data, movimentos]) => ({ data, movimentos }));
});

function estiloIcone(mov: MovimentoExtratoDto) {
  if (mov.faturaAgrupada) return { icone: icones.cartao, bg: "bg-[#fde68a]" };
  if (mov.tipo === "transferencia") return { icone: icones.desfazer, bg: "bg-sky-100" };
  if (mov.tipo === "entrada") return { icone: icones.entradas, bg: "bg-emerald-100" };
  return { icone: icones.saidas, bg: "bg-rose-100" };
}

function escolherExportacao(formato: FormatoExportacaoExtrato) {
  menuExportarAberto.value = false;
  void exportar(formato);
}
</script>

<template>
  <div class="space-y-4 sm:space-y-5">
    <!-- Cabeçalho limpo: Voltar + Conta + Importar / Exportar -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex min-w-0 flex-wrap items-center gap-2.5">
        <RouterLink
          to="/contas"
          class="nb-button inline-flex items-center gap-1.5 bg-white px-3 py-2 text-xs font-bold text-zinc-900 hover:bg-[#f2ede1]"
        >
          <component :is="icones.voltar" class="h-4 w-4" aria-hidden="true" />
          Contas
        </RouterLink>

        <div class="min-w-0">
          <h2 class="truncate font-display text-2xl leading-tight sm:text-3xl">
            {{ dados?.conta.nome ?? contaAtual?.nome ?? "Extrato" }}
          </h2>
        </div>

        <div v-if="opcoesContas.length > 1" class="w-44">
          <UiSelect
            id="extrato-seletor-conta"
            :model-value="contaId"
            :opcoes="opcoesContas"
            aria-label="Trocar conta"
            @update:model-value="trocarConta"
          />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UiButton variante="light" @click="modalImportarAberto = true">
          <component :is="icones.upload" class="h-4 w-4" aria-hidden="true" />
          Importar extrato
        </UiButton>

        <div class="relative">
          <UiButton
            variante="dark"
            :disabled="!dados || exportandoFormato !== null"
            :carregando="exportandoFormato !== null"
            :aria-expanded="menuExportarAberto"
            @click="menuExportarAberto = !menuExportarAberto"
          >
            <component :is="icones.download" class="h-4 w-4" aria-hidden="true" />
            Exportar
            <component :is="icones.abrirLista" class="h-3.5 w-3.5" aria-hidden="true" />
          </UiButton>

          <div
            v-if="menuExportarAberto"
            class="sketch-popover absolute right-0 z-30 mt-2 w-60 p-1.5"
            role="menu"
          >
            <button
              v-for="fmt in FORMATOS"
              :key="fmt.id"
              type="button"
              role="menuitem"
              class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-[#f2ede1]"
              :class="fmt.destaque ? 'bg-[#a7f3d0]/60' : ''"
              @click="escolherExportacao(fmt.id)"
            >
              <div>
                <p class="text-xs font-bold text-zinc-950">{{ fmt.rotulo }}</p>
                <p class="text-[10px] font-medium text-zinc-600">{{ fmt.detalhe }}</p>
              </div>
              <component :is="icones.download" class="h-4 w-4 shrink-0 text-zinc-700" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Barra compacta de filtros -->
    <UiPanel class="p-3.5 sm:p-4">
      <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Modo de filtro do extrato"
            class="grid grid-cols-2 gap-1 rounded-xl border-2 border-zinc-900 bg-[#f2ede1] p-1 sm:inline-flex sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              :aria-selected="modo === 'mes'"
              class="rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition"
              :class="
                modo === 'mes'
                  ? 'border-zinc-900 bg-[#a7f3d0] text-zinc-950 shadow-[2px_2px_0_#1f1f23]'
                  : 'border-transparent text-zinc-700 hover:bg-white/70'
              "
              @click="modo = 'mes'"
            >
              Por mês
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="modo === 'periodo'"
              class="rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition"
              :class="
                modo === 'periodo'
                  ? 'border-zinc-900 bg-[#a7f3d0] text-zinc-950 shadow-[2px_2px_0_#1f1f23]'
                  : 'border-transparent text-zinc-700 hover:bg-white/70'
              "
              @click="modo = 'periodo'"
            >
              Por período
            </button>
          </div>

          <div
            v-if="modo === 'mes'"
            class="nb-chip flex w-full items-center justify-between gap-1 rounded-xl bg-white px-2 py-1 sm:inline-flex sm:w-auto sm:justify-start"
          >
            <button
              type="button"
              class="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg p-1.5 transition hover:bg-zinc-100"
              aria-label="Mês anterior"
              @click="deslocarMes(-1)"
            >
              <component :is="icones.voltar" class="h-4 w-4" aria-hidden="true" />
            </button>
            <span class="min-w-[5rem] text-center font-mono-num text-xs font-bold">
              {{ formatarCompetenciaBR(m) }}
            </span>
            <button
              type="button"
              class="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg p-1.5 transition hover:bg-zinc-100"
              aria-label="Próximo mês"
              @click="deslocarMes(1)"
            >
              <component :is="icones.avancar" class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div v-else class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
            <div class="grid grid-cols-2 gap-2.5 sm:flex sm:items-end">
              <UiField id="extrato-data-inicio" label="De">
                <UiInput id="extrato-data-inicio" v-model="dataInicio" type="date" />
              </UiField>
              <UiField id="extrato-data-fim" label="Até">
                <UiInput id="extrato-data-fim" v-model="dataFim" type="date" />
              </UiField>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                type="button"
                class="rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-[#fde68a]"
                @click="aplicarAtalhoDias(30)"
              >
                30d
              </button>
              <button
                type="button"
                class="rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-[#fde68a]"
                @click="aplicarAtalhoDias(90)"
              >
                90d
              </button>
              <button
                type="button"
                class="rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-[#fde68a]"
                @click="aplicarAnoAtual"
              >
                Ano
              </button>
            </div>
          </div>
        </div>

        <p
          v-if="!periodoValido"
          class="rounded-xl border-2 border-rose-400 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
          role="alert"
        >
          A data final deve ser maior ou igual à data inicial.
        </p>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2.5">
          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status">
            <button
              v-for="op in OPCOES_STATUS"
              :key="op.id"
              type="button"
              class="rounded-lg border-2 px-2.5 py-1 text-xs font-bold transition"
              :class="
                status === op.id
                  ? 'border-zinc-900 bg-[#fde68a] text-zinc-950 shadow-[2px_2px_0_#1f1f23]'
                  : 'border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900'
              "
              @click="status = op.id"
            >
              {{ op.rotulo }}
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por tipo">
            <button
              v-for="op in OPCOES_TIPO"
              :key="op.id || 'todos'"
              type="button"
              class="rounded-lg border-2 px-2.5 py-1 text-xs font-bold transition"
              :class="
                tipo === op.id
                  ? 'border-zinc-900 bg-[#bae6fd] text-zinc-950 shadow-[2px_2px_0_#1f1f23]'
                  : 'border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900'
              "
              @click="tipo = op.id"
            >
              {{ op.rotulo }}
            </button>
          </div>
        </div>
      </div>
    </UiPanel>

    <!-- Erro / Skeleton -->
    <ErroEstado v-if="erro" :falha="erro" titulo="Não foi possível carregar o extrato" @tentar="carregar" />

    <div v-else-if="carregando && !dados" class="space-y-4">
      <div class="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <div v-for="n in 4" :key="n" class="nb-panel min-w-0 rounded-2xl bg-white p-4" aria-hidden="true">
          <div class="skeleton mb-4 h-3 w-20" />
          <div class="skeleton h-6 w-28" />
        </div>
      </div>
      <UiPanel class="p-4 sm:p-6"><UiSkeleton :linhas="6" /></UiPanel>
    </div>

    <template v-else-if="dados">
      <!-- 4 KPIs (2x2 no mobile, 4 colunas em desktop) -->
      <div class="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <MetricCard rotulo="Saldo anterior" :icone="icones.saldo">
          <template #valor><MoneyValue :centavos="dados.resumo.saldoAnteriorCents" /></template>
        </MetricCard>

        <MetricCard rotulo="Entradas" :icone="icones.entradas" tom="verde">
          <template #valor><MoneyValue :centavos="dados.resumo.totalEntradasCents" tipo="entrada" /></template>
        </MetricCard>

        <MetricCard rotulo="Saídas" :icone="icones.saidas" tom="rose">
          <template #valor><MoneyValue :centavos="dados.resumo.totalSaidasCents" tipo="saida" /></template>
        </MetricCard>

        <MetricCard rotulo="Saldo final" :icone="icones.margem" tom="ambar">
          <template #valor><MoneyValue :centavos="dados.resumo.saldoFinalCents" /></template>
        </MetricCard>
      </div>

      <!-- Folha contábil única estilo extrato bancário -->
      <UiPanel class="overflow-hidden">
        <!-- Âncora de abertura -->
        <div class="flex items-center justify-between gap-3 border-b-2 border-zinc-900 bg-[#faf7f0] px-4 py-3 text-xs sm:px-5">
          <div>
            <p class="font-bold text-zinc-950">Saldo anterior</p>
            <p class="text-[11px] font-medium text-zinc-600">
              Antes de {{ formatarBR(dados.periodo.dataInicio) }}
            </p>
          </div>
          <MoneyValue :centavos="dados.resumo.saldoAnteriorCents" class="font-mono-num text-sm font-bold" />
        </div>

        <EmptyState
          v-if="dados.movimentos.length === 0"
          titulo="Nenhuma movimentação neste filtro."
          descricao="Altere o mês, período, status ou tipo — ou importe um extrato OFX, CSV ou XLSX."
        />

        <!-- Grupos cronológicos por dia -->
        <div v-else>
          <div v-for="grupo in gruposPorDia" :key="grupo.data">
            <div class="border-y border-zinc-200 bg-[#f6f2e8] px-4 py-1.5 font-mono-num text-[11px] font-bold uppercase tracking-[.1em] text-zinc-700 sm:px-5">
              {{ formatarBR(grupo.data) }}
            </div>

            <ul class="divide-y divide-zinc-200/80">
              <li
                v-for="mov in grupo.movimentos"
                :key="mov.id"
                class="flex items-center gap-3 px-4 py-3 transition hover:bg-[#faf7f0]/60 sm:px-5"
              >
                <span
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-900/20"
                  :class="estiloIcone(mov).bg"
                >
                  <component :is="estiloIcone(mov).icone" class="h-4 w-4 text-zinc-900" aria-hidden="true" />
                </span>

                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p class="min-w-0 truncate text-sm font-bold text-zinc-950">
                      {{ mov.descricao }}
                    </p>
                    <RouterLink
                      v-if="mov.faturaAgrupada"
                      :to="{
                        path: '/cartoes',
                        query: {
                          cartaoId: String(mov.faturaAgrupada.cartaoId),
                          m: mov.faturaAgrupada.competencia,
                        },
                      }"
                      class="shrink-0 rounded-md border border-zinc-900 bg-[#fde68a] px-1.5 py-0.5 text-[10px] font-bold text-zinc-950 hover:bg-amber-300"
                    >
                      {{ mov.faturaAgrupada.quantidadeItens }} itens · Ver fatura
                    </RouterLink>
                  </div>

                  <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-zinc-600">
                    <span>{{ mov.categoriaNome }}</span>
                    <span v-if="mov.contaContraparteNome">· {{ mov.contaContraparteNome }}</span>
                    <StatusBadge :status="mov.status" :tipo="mov.tipo" />
                  </div>
                </div>

                <div class="shrink-0 text-right">
                  <MoneyValue
                    :centavos="mov.valorCents"
                    :tipo="mov.valorAssinadoCents >= 0 ? 'entrada' : 'saida'"
                    class="text-sm font-bold"
                  />
                  <p class="mt-0.5 font-mono-num text-[11px] font-medium text-zinc-500">
                    Saldo <MoneyValue :centavos="mov.saldoAposCents" />
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <!-- Âncora de fechamento -->
        <div class="flex items-center justify-between gap-3 border-t-2 border-zinc-900 bg-[#faf7f0] px-4 py-3 text-xs sm:px-5">
          <div>
            <p class="font-bold text-zinc-950">Saldo final</p>
            <p class="text-[11px] font-medium text-zinc-600">
              Em {{ formatarBR(dados.periodo.dataFim) }} · {{ dados.resumo.quantidadeMovimentos }}
              {{ dados.resumo.quantidadeMovimentos === 1 ? "movimentação" : "movimentações" }}
            </p>
          </div>
          <MoneyValue :centavos="dados.resumo.saldoFinalCents" class="font-mono-num text-base font-bold" />
        </div>
      </UiPanel>
    </template>

    <ImportarExtratoModal
      :aberto="modalImportarAberto"
      :conta="contaAtual"
      :categorias="catalogos.categorias"
      @fechar="modalImportarAberto = false"
    />
  </div>
</template>
