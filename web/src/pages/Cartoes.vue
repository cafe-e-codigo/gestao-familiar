<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { FaturaResumo } from "@orcamento-familiar/contracts";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import { cartoes as apiCartoes, type EntradaCartao, type ItemCartao } from "@/api/modules/cartoes";
import { useCartoes } from "@/composables/useCartoes";
import { competenciaVigenteCartao } from "@/composables/useCicloCartao";
import { useCompetencia } from "@/composables/useCompetencia";
import { useContas } from "@/composables/useContas";
import { useDate } from "@/composables/useDate";
import {
  ehParcelado,
  projetarParcelasFuturas,
  resumirParcelamentoFatura,
} from "@/composables/useParcelasCartao";
import { useCatalogosStore } from "@/stores/catalogos";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";
import CartaoCard from "@/components/domain/CartaoCard.vue";
import CartaoForm from "@/components/domain/CartaoForm.vue";
import CompetenciaNav from "@/components/domain/CompetenciaNav.vue";
import ImportarFaturaModal from "@/components/domain/ImportarFaturaModal.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import MetricCard from "@/components/ui/MetricCard.vue";
import ModalDialog from "@/components/ui/ModalDialog.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import SectionTitle from "@/components/ui/SectionTitle.vue";
import StatusBadge from "@/components/ui/StatusBadge.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiPanel from "@/components/ui/UiPanel.vue";
import UiSkeleton from "@/components/ui/UiSkeleton.vue";

const {
  itens,
  carregando,
  erro,
  carregar,
  criar,
  editar,
  excluir,
  limiteTotal,
  limiteDisponivelTotal,
  faturasAtuaisTotal,
} = useCartoes();

const { itens: contasLista } = useContas();
const catalogos = useCatalogosStore();
const invalidacao = useInvalidacaoStore();
const toast = useToastStore();
const { m, explicito } = useCompetencia();
const { formatarBR, formatarCompetenciaBR, hojeCalendario } = useDate();

const TONS: Array<"coral" | "lilac" | "mint"> = ["lilac", "coral", "mint"];

const rota = useRoute();
const router = useRouter();
const selecionadoId = ref<number | null>(null);
watch(
  () => rota.query.cartaoId,
  (valor) => {
    const id = typeof valor === "string" ? Number(valor) : NaN;
    if (Number.isInteger(id) && id > 0) {
      selecionadoId.value = id;
    }
  },
  { immediate: true },
);
const cartaoSelecionado = computed<ItemCartao | null>(
  () => itens.value.find((c) => c.id === selecionadoId.value) ?? itens.value[0] ?? null,
);

watch(
  cartaoSelecionado,
  (cartao) => {
    if (!cartao || explicito.value) return;
    const compAlvo =
      cartao.faturaAtualCompetencia ??
      competenciaVigenteCartao(hojeCalendario(), cartao.diaFechamento);
    if (compAlvo !== m.value) {
      void router.replace({ query: { ...rota.query, m: compAlvo } });
    }
  },
  { immediate: true },
);

function selecionarCartao(cartao: ItemCartao) {
  selecionadoId.value = cartao.id;
  const compAlvo =
    cartao.faturaAtualCompetencia ??
    competenciaVigenteCartao(hojeCalendario(), cartao.diaFechamento);
  if (compAlvo !== m.value || rota.query.cartaoId !== String(cartao.id)) {
    void router.replace({
      query: { ...rota.query, cartaoId: String(cartao.id), m: compAlvo },
    });
  }
}

const fatura = ref<FaturaResumo | null>(null);
const carregandoFatura = ref(false);
const processandoFatura = ref(false);
const filtroTipoCartao = ref<string>("todos");
const mesExpandido = ref<string | null>(null);

const tiposCartaoDisponiveis = computed(() => {
  const unicos = new Set<string>();
  for (const item of fatura.value?.itens ?? []) {
    if (item.cartaoTipo) unicos.add(item.cartaoTipo);
  }
  return [...unicos];
});

const resumoParcelas = computed(() => resumirParcelamentoFatura(fatura.value?.itens ?? []));
const projecaoFutura = computed(() =>
  projetarParcelasFuturas(m.value, fatura.value?.itens ?? []),
);

const itensFaturaFiltrados = computed(() => {
  const todos = fatura.value?.itens ?? [];
  if (filtroTipoCartao.value === "todos") return todos;
  if (filtroTipoCartao.value === "parcelados") return todos.filter((i) => ehParcelado(i));
  return todos.filter((i) => i.cartaoTipo === filtroTipoCartao.value);
});

async function carregarFatura() {
  const alvo = cartaoSelecionado.value;
  if (!alvo) {
    fatura.value = null;
    return;
  }
  carregandoFatura.value = true;
  try {
    fatura.value = await apiCartoes.fatura(alvo.id, m.value);
  } catch {
    fatura.value = null;
  } finally {
    carregandoFatura.value = false;
  }
}

watch([() => cartaoSelecionado.value?.id, m], () => {
  filtroTipoCartao.value = "todos";
  mesExpandido.value = null;
});

watch([() => cartaoSelecionado.value?.id, m, () => invalidacao.token], () => void carregarFatura(), {
  immediate: true,
});

/* ---------- CRUD cartão ---------- */
const modo = ref<"novo" | "editar" | null>(null);
const cartaoEditando = ref<ItemCartao | null>(null);
const salvando = ref(false);
const falhaForm = ref<ErroApi | null>(null);
const confirmandoExclusao = ref<ItemCartao | null>(null);
const excluindo = ref(false);
const falhaExclusao = ref<string | null>(null);

/* ---------- Wizard de importação ---------- */
const cartaoImportando = ref<ItemCartao | null>(null);

function abrirNovo() {
  modo.value = "novo";
  cartaoEditando.value = null;
  falhaForm.value = null;
}

function abrirEdicao(cartao: ItemCartao) {
  modo.value = "editar";
  cartaoEditando.value = cartao;
  falhaForm.value = null;
}

function fecharForm() {
  modo.value = null;
  cartaoEditando.value = null;
  falhaForm.value = null;
}

async function salvarCartao(entrada: EntradaCartao) {
  if (salvando.value) return;
  salvando.value = true;
  falhaForm.value = null;
  try {
    if (modo.value === "novo") {
      await criar(entrada);
      toast.mostrar("Cartão criado.", "sucesso");
    } else if (cartaoEditando.value) {
      await editar(cartaoEditando.value.id, entrada);
      toast.mostrar("Cartão atualizado.", "sucesso");
    }
    fecharForm();
  } catch (falha) {
    falhaForm.value = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
  } finally {
    salvando.value = false;
  }
}

async function confirmarExclusao() {
  const alvo = confirmandoExclusao.value;
  if (!alvo || excluindo.value) return;
  excluindo.value = true;
  falhaExclusao.value = null;
  try {
    await excluir(alvo.id);
    confirmandoExclusao.value = null;
  } catch (falha) {
    confirmandoExclusao.value = null;
    falhaExclusao.value =
      falha instanceof ErroApi ? (falha.detail ?? "Não foi possível excluir.") : "Erro ao excluir.";
  } finally {
    excluindo.value = false;
  }
}

async function pagarFatura() {
  if (!cartaoSelecionado.value || processandoFatura.value) return;
  processandoFatura.value = true;
  try {
    await apiCartoes.pagarFatura(cartaoSelecionado.value.id, m.value);
    invalidacao.invalidar();
    toast.mostrar("Fatura paga com sucesso.", "sucesso");
  } catch (falha) {
    toast.mostrar(
      falha instanceof ErroApi ? (falha.detail ?? "Não foi possível pagar a fatura.") : "Falha ao pagar.",
      "erro",
    );
  } finally {
    processandoFatura.value = false;
  }
}

async function desfazerPagamento() {
  if (!cartaoSelecionado.value || processandoFatura.value) return;
  processandoFatura.value = true;
  try {
    await apiCartoes.desfazerPagamentoFatura(cartaoSelecionado.value.id, m.value);
    invalidacao.invalidar();
    toast.mostrar("Pagamento da fatura desfeito.", "sucesso");
  } catch (falha) {
    toast.mostrar(
      falha instanceof ErroApi ? (falha.detail ?? "Não foi possível desfazer.") : "Falha ao desfazer.",
      "erro",
    );
  } finally {
    processandoFatura.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Métricas de cima -->
    <div class="grid gap-4 sm:grid-cols-3">
      <MetricCard rotulo="Limite total" :icone="icones.cartao">
        <template #valor><MoneyValue :centavos="limiteTotal" /></template>
        <p class="mt-2 text-xs font-medium text-zinc-600">Soma dos limites cadastrados</p>
      </MetricCard>

      <MetricCard rotulo="Faturas a pagar" :icone="icones.saidas" tom="rose">
        <template #valor><MoneyValue :centavos="faturasAtuaisTotal" /></template>
        <p class="mt-2 text-xs font-medium text-zinc-600">Total pendente nos cartões</p>
      </MetricCard>

      <MetricCard rotulo="Limite disponível" :icone="icones.saldo" tom="verde">
        <template #valor><MoneyValue :centavos="limiteDisponivelTotal" /></template>
        <p class="mt-2 text-xs font-medium text-zinc-600">Livre após compras em aberto</p>
      </MetricCard>
    </div>

    <div
      v-if="falhaExclusao"
      class="nb-panel rounded-xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-950"
      role="alert"
    >
      {{ falhaExclusao }}
      <button type="button" class="ml-3 text-xs underline" @click="falhaExclusao = null">
        Dispensar
      </button>
    </div>

    <section aria-labelledby="titulo-cartoes">
      <SectionTitle id="titulo-cartoes" eyebrow="Seus cartões" titulo="Cartões de crédito">
        <template #acao>
          <UiButton variante="dark" @click="abrirNovo">
            <component :is="icones.adicionar" class="h-4 w-4" aria-hidden="true" />
            Novo cartão
          </UiButton>
        </template>
      </SectionTitle>

      <UiSkeleton v-if="carregando && itens.length === 0" :linhas="3" />
      <ErroEstado v-else-if="erro && itens.length === 0" :falha="erro" @tentar="carregar" />
      <EmptyState
        v-else-if="itens.length === 0"
        titulo="Nenhum cartão cadastrado."
        descricao="Cadastre seu primeiro cartão de crédito para importar faturas PDF, Excel ou CSV."
        :icone="icones.cartao"
      >
        <div class="mt-4">
          <UiButton variante="dark" @click="abrirNovo">Novo cartão</UiButton>
        </div>
      </EmptyState>

      <div v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <CartaoCard
          v-for="(cartao, idx) in itens"
          :key="cartao.id"
          :cartao="cartao"
          :selecionado="cartaoSelecionado?.id === cartao.id"
          :tom="TONS[idx % TONS.length]"
          @selecionar="selecionarCartao(cartao)"
          @importar="cartaoImportando = cartao"
          @editar="abrirEdicao(cartao)"
          @excluir="confirmandoExclusao = cartao"
        />
      </div>
    </section>

    <!-- Detalhe da fatura selecionada -->
    <UiPanel v-if="cartaoSelecionado" class="p-5 sm:p-6">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
            Fatura · {{ formatarCompetenciaBR(m) }}
          </p>
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="font-display text-2xl leading-tight">{{ cartaoSelecionado.nome }}</h3>
            <span
              v-if="fatura"
              class="nb-chip px-2.5 py-0.5 text-[11px] font-bold"
              :class="
                fatura.status === 'paga'
                  ? 'bg-[#a7f3d0] text-emerald-950'
                  : fatura.fechada
                    ? 'bg-[#fde68a] text-amber-950'
                    : 'bg-white text-zinc-900'
              "
            >
              {{
                fatura.status === "paga"
                  ? "Fatura paga"
                  : fatura.fechada
                    ? "Fatura fechada"
                    : "Fatura aberta"
              }}
            </span>
          </div>
          <p v-if="fatura" class="mt-1 text-xs font-medium text-zinc-600">
            {{ fatura.fechada ? "Fechou em" : "Fecha em" }}
            <span class="font-mono-num font-bold">{{ formatarBR(fatura.dataFechamento) }}</span>
            <template v-if="fatura.dataVencimento">
              · Vence em
              <span class="font-mono-num font-bold">{{ formatarBR(fatura.dataVencimento) }}</span>
            </template>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <CompetenciaNav :m="m" />
          <UiButton
            v-if="fatura && fatura.itens.length > 0"
            variante="light"
            @click="cartaoImportando = cartaoSelecionado"
          >
            Atualizar fatura
          </UiButton>
          <UiButton
            v-if="fatura?.status === 'aberta' || fatura?.status === 'fechada'"
            variante="green"
            :carregando="processandoFatura"
            @click="pagarFatura"
          >
            Pagar fatura (<MoneyValue :centavos="fatura.pendenteCents" />)
          </UiButton>
          <UiButton
            v-else-if="fatura?.status === 'paga'"
            variante="light"
            :carregando="processandoFatura"
            @click="desfazerPagamento"
          >
            Desfazer pagamento
          </UiButton>
        </div>
      </div>

      <UiSkeleton v-if="carregandoFatura" :linhas="4" />
      <EmptyState
        v-else-if="!fatura || fatura.itens.length === 0"
        titulo="Nenhuma compra nesta fatura."
        descricao="Importe um arquivo .pdf, .xlsx ou .csv para lançar os itens desta competência."
      >
        <div class="mt-4">
          <UiButton variante="dark" @click="cartaoImportando = cartaoSelecionado">
            Importar fatura
          </UiButton>
        </div>
      </EmptyState>

      <div v-else class="space-y-4">
        <div
          v-if="resumoParcelas.qtdParcelados > 0"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-2.5 text-xs"
        >
          <div>
            <span class="font-semibold text-zinc-600">À vista: </span>
            <span class="font-bold text-zinc-900">
              {{ resumoParcelas.qtdAVista }} compra(s) ·
              <MoneyValue :centavos="resumoParcelas.totalAVistaCents" />
            </span>
          </div>
          <div>
            <span class="font-semibold text-zinc-600">Parcelado nesta fatura: </span>
            <span class="font-bold text-purple-950">
              {{ resumoParcelas.qtdParcelados }} compra(s) ·
              <MoneyValue :centavos="resumoParcelas.totalParceladosCents" />
            </span>
          </div>
        </div>

        <div
          v-if="tiposCartaoDisponiveis.length > 0 || resumoParcelas.qtdParcelados > 0"
          class="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            class="nb-chip px-2.5 py-1 text-xs font-bold transition"
            :class="filtroTipoCartao === 'todos' ? 'bg-[#1f1f23] text-white' : 'bg-white text-zinc-800'"
            @click="filtroTipoCartao = 'todos'"
          >
            Todos ({{ fatura.itens.length }})
          </button>
          <button
            v-if="resumoParcelas.qtdParcelados > 0"
            type="button"
            class="nb-chip px-2.5 py-1 text-xs font-bold transition"
            :class="filtroTipoCartao === 'parcelados' ? 'bg-[#e9d5ff] text-purple-950' : 'bg-white text-zinc-800'"
            @click="filtroTipoCartao = 'parcelados'"
          >
            Parcelados ({{ resumoParcelas.qtdParcelados }})
          </button>
          <button
            v-for="tipoItem in tiposCartaoDisponiveis"
            :key="tipoItem"
            type="button"
            class="nb-chip px-2.5 py-1 text-xs font-bold transition"
            :class="filtroTipoCartao === tipoItem ? 'bg-[#fde68a] text-amber-950' : 'bg-white text-zinc-800'"
            @click="filtroTipoCartao = tipoItem"
          >
            {{ tipoItem }}
          </button>
        </div>

        <div class="space-y-2">
          <div
            v-for="item in itensFaturaFiltrados"
            :key="item.id"
            class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 py-3 last:border-0"
          >
            <div class="min-w-0 flex-1">
              <p class="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                <span class="truncate">{{ item.descricao }}</span>
                <span
                  v-if="item.parcelaAtual && item.parcelaTotal"
                  class="inline-flex items-center rounded-md border border-zinc-900/50 px-1.5 py-0.5 text-[10px] font-bold"
                  :class="
                    item.parcelaAtual === item.parcelaTotal
                      ? 'bg-[#a7f3d0] text-emerald-950'
                      : 'bg-[#e9d5ff] text-purple-950'
                  "
                >
                  Parcela {{ item.parcelaAtual }}/{{ item.parcelaTotal }}
                  <template v-if="item.parcelaAtual === item.parcelaTotal"> · última</template>
                  <template v-else> · faltam {{ item.parcelaTotal - item.parcelaAtual }}</template>
                </span>
              </p>
              <p class="text-[11px] text-zinc-600">
                {{ item.categoria.nome }} · {{ formatarBR(item.data) }}
                <span
                  v-if="item.cartaoTipo || item.cartaoFinal"
                  class="ml-1.5 inline-block rounded border border-zinc-900/40 bg-[#faf7f0] px-1.5 py-0.2 font-semibold text-zinc-800"
                >
                  {{ [item.cartaoTipo, item.cartaoFinal ? `••${item.cartaoFinal}` : null].filter(Boolean).join(" · ") }}
                </span>
              </p>
            </div>
            <div class="flex items-center gap-3">
              <StatusBadge :status="item.status" />
              <MoneyValue :centavos="item.valorCents" tipo="saida" class="text-sm font-bold" />
            </div>
          </div>
        </div>

        <div
          v-if="projecaoFutura.length > 0"
          class="rounded-xl border-2 border-zinc-900 bg-[#faf7f0] p-4"
        >
          <div class="mb-3">
            <p class="text-xs font-bold uppercase tracking-[.12em] text-zinc-700">
              Próximas faturas já comprometidas
            </p>
            <p class="text-[11px] text-zinc-600">
              Projeção calculada das parcelas restantes (sem gerar lançamentos duplicados).
            </p>
          </div>
          <div class="space-y-2">
            <div
              v-for="mes in projecaoFutura"
              :key="mes.competencia"
              class="rounded-lg border border-zinc-900/40 bg-white"
            >
              <button
                type="button"
                class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold hover:bg-zinc-50"
                @click="mesExpandido = mesExpandido === mes.competencia ? null : mes.competencia"
              >
                <span>
                  {{ formatarCompetenciaBR(mes.competencia) }}
                  <span class="ml-1.5 font-medium text-zinc-600">
                    ({{ mes.qtdParcelas }} {{ mes.qtdParcelas === 1 ? "parcela" : "parcelas" }})
                  </span>
                </span>
                <span class="flex items-center gap-2">
                  <MoneyValue :centavos="mes.totalCents" tipo="saida" />
                  <span class="text-[10px] text-zinc-500">
                    {{ mesExpandido === mes.competencia ? "▲" : "▼" }}
                  </span>
                </span>
              </button>
              <div
                v-if="mesExpandido === mes.competencia"
                class="space-y-1.5 border-t border-zinc-200 px-3 py-2 text-xs"
              >
                <div
                  v-for="it in mes.itens"
                  :key="`${mes.competencia}-${it.id}`"
                  class="flex items-center justify-between gap-2"
                >
                  <span class="truncate text-zinc-800">
                    {{ it.descricao }}
                    <span class="ml-1 text-[10px] font-bold text-purple-900">
                      (Parcela {{ it.parcelaFutura }}/{{ it.parcelaTotal }})
                    </span>
                  </span>
                  <MoneyValue :centavos="it.valorCents" class="shrink-0 font-mono-num font-bold" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </UiPanel>

    <!-- Modal CRUD cartão -->
    <ModalDialog
      :aberto="modo !== null"
      :titulo="modo === 'editar' ? 'Editar cartão' : 'Novo cartão'"
      eyebrow="Cartão de crédito"
      @fechar="fecharForm"
    >
      <CartaoForm
        v-if="modo !== null"
        :modo="modo"
        :cartao="cartaoEditando"
        :contas="contasLista"
        :falha="falhaForm"
        :salvando="salvando"
        form-id="form-cartao"
        ocultar-acoes
        @salvar="salvarCartao"
        @cancelar="fecharForm"
      />
      <template v-if="modo !== null" #footer>
        <div class="flex flex-wrap justify-end gap-3">
          <UiButton variante="light" @click="fecharForm">Cancelar</UiButton>
          <UiButton variante="dark" tipo="submit" form="form-cartao" :carregando="salvando">
            {{ modo === "editar" ? "Salvar alterações" : "Criar cartão" }}
          </UiButton>
        </div>
      </template>
    </ModalDialog>

    <!-- Confirmação exclusão -->
    <ModalDialog
      :aberto="confirmandoExclusao !== null"
      titulo="Excluir cartão?"
      eyebrow="Confirmar"
      @fechar="confirmandoExclusao = null"
    >
      <p class="text-sm text-zinc-700">
        O cartão <strong>{{ confirmandoExclusao?.nome }}</strong> será removido. Cartões com
        lançamentos vinculados não podem ser excluídos.
      </p>
      <template #footer>
        <div class="flex justify-end gap-3">
          <UiButton variante="light" @click="confirmandoExclusao = null">Cancelar</UiButton>
          <UiButton variante="dark" :carregando="excluindo" @click="confirmarExclusao">
            Excluir cartão
          </UiButton>
        </div>
      </template>
    </ModalDialog>

    <!-- Wizard importação PDF / XLSX -->
    <ImportarFaturaModal
      :aberto="cartaoImportando !== null"
      :cartao="cartaoImportando"
      :competencia-inicial="m"
      :categorias="catalogos.categorias"
      @fechar="cartaoImportando = null"
    />
  </div>
</template>
