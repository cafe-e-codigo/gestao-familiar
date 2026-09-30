<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import type { EntradaLancamento, ItemLancamento } from "@/api/modules/lancamentos";
import { useCatalogosStore } from "@/stores/catalogos";
import LancamentoForm from "@/components/domain/LancamentoForm.vue";
import LancamentoLinha from "@/components/domain/LancamentoLinha.vue";
import DataTable from "@/components/ui/DataTable.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import MetricCard from "@/components/ui/MetricCard.vue";
import ModalDialog from "@/components/ui/ModalDialog.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import SectionTitle from "@/components/ui/SectionTitle.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiSkeleton from "@/components/ui/UiSkeleton.vue";
import { useLancamentos } from "@/composables/useLancamentos";
import { useCompetencia } from "@/composables/useCompetencia";
import { useResumo } from "@/composables/useResumo";
import { useDate } from "@/composables/useDate";
import { useToastStore } from "@/stores/toast";

/**
 * SPEC-UI §4.2-4 — /lancamentos:
 *  - 3 resumos "Já pagos / A vencer / Em dia" + % de saúde de `porStatus` (G2);
 *  - lista `order=data_desc`, offset `pageSize=100`, "Carregar mais" (sem
 *    scroll infinito), cabeçalho anuncia "N lançamentos";
 *  - modal dirigido por rota (`?novo=1` / `?editar=<id>`) — o voltar fecha;
 *  - `409 lancamento-pago` → painel inline com botão "Desfazer pagamento",
 *    nunca toast (§7); `registro-duplicado` → aviso inline sem ação destrutiva;
 *  - a linha de cabeçalho reserva o slot de busca/filtros (P1) — sem controle
 *    morto no P0.
 */
const rota = useRoute();
const router = useRouter();
const toast = useToastStore();
const catalogos = useCatalogosStore();
const { formatarCompetenciaBR } = useDate();

/** `?m=` só escopa os 3 resumos; a lista nunca envia competência em P0 (A3). */
const { m } = useCompetencia();
const {
  dados: resumo,
  carregando: carregandoResumo,
  erro: erroResumo,
  carregar: recarregarResumo,
} = useResumo(m);

const {
  itens,
  total,
  carregando,
  carregandoMais,
  erro,
  temMais,
  carregar,
  carregarMais,
  criar,
  editar,
  excluir,
  pagar,
  desfazerPagamento,
} = useLancamentos({ pageSize: 100 });

/* ---------- resumos (G2) ---------- */
const porStatus = computed(() => resumo.value?.porStatus ?? null);

/**
 * % de saúde — fórmula literal do referencial `Home.tsx:159`:
 * `totalCount ? Math.round((paidItems / totalCount) * 100) : 0`.
 *
 * `qtdPendente` do servidor já embute os atrasados, logo
 * `qtdPago / (qtdPago + qtdPendente)` é o mesmo que
 * `paid / (paid + pending + late)` (conjuntos disjuntos no referencial).
 * Guarda de divisão por zero devolve **0** (igual ao referencial) — mês sem
 * nenhuma saída não é "100% saudável", é 0 itens avaliados.
 */
const saudePercentual = computed(() => {
  const status = porStatus.value;
  if (!status) return 0;
  const totalItens = status.qtdPago + status.qtdPendente;
  return totalItens === 0 ? 0 : Math.round((status.qtdPago / totalItens) * 100);
});

const pendentesEmDia = computed(() => {
  const status = porStatus.value;
  if (!status) return 0;
  return Math.max(0, status.qtdPendente - status.qtdAtrasado);
});

const notaEmDia = computed(() => {
  const status = porStatus.value;
  if (!status) return "";
  const atrasadas =
    status.qtdAtrasado > 0 ? `${status.qtdAtrasado} conta(s) atrasada(s)` : "nenhuma atrasada";
  return `${pendentesEmDia.value} pendente(s) em dia · ${atrasadas}`;
});

/* ---------- modal dirigido por rota ---------- */
const idEdicao = computed(() => {
  const valor = rota.query.editar;
  if (typeof valor !== "string") return null;
  const id = Number(valor);
  return Number.isInteger(id) && id > 0 ? id : null;
});
const abertoNovo = computed(() => rota.query.novo === "1");
const modalAberto = computed(() => abertoNovo.value || idEdicao.value !== null);
const itemEditando = computed<ItemLancamento | null>(
  () => itens.value.find((item) => item.id === idEdicao.value) ?? null,
);

const salvando = ref(false);
const falhaForm = ref<ErroApi | null>(null);
const ocupadoId = ref<number | null>(null);
const conflito = ref<{ falha: ErroApi; item: ItemLancamento | null } | null>(null);
const excluindo = ref(false);
const confirmandoExclusao = ref<ItemLancamento | null>(null);

function abrirNovo() {
  falhaForm.value = null;
  conflito.value = null;
  void router.push({ path: "/lancamentos", query: { novo: "1" } });
}

function abrirEdicao(item: ItemLancamento) {
  falhaForm.value = null;
  conflito.value = null;
  void router.push({ path: "/lancamentos", query: { editar: String(item.id) } });
}

function fecharModal() {
  falhaForm.value = null;
  const query = rota.query.m ? { m: String(rota.query.m) } : {};
  void router.replace({ path: "/lancamentos", query });
}

async function aoSalvar(entrada: EntradaLancamento) {
  salvando.value = true;
  falhaForm.value = null;
  try {
    if (abertoNovo.value) {
      await criar(entrada);
      toast.mostrar("Lançamento salvo.", "sucesso");
    } else if (itemEditando.value) {
      await editar(itemEditando.value.id, entrada);
      toast.mostrar("Lançamento atualizado.", "sucesso");
    }
    fecharModal();
  } catch (falha) {
    const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    falhaForm.value = erroApi;
    if (erroApi.code === "lancamento-pago") {
      conflito.value = { falha: erroApi, item: itemEditando.value };
    }
  } finally {
    salvando.value = false;
  }
}

async function alternarPagamento(item: ItemLancamento) {
  if (ocupadoId.value !== null) return;
  ocupadoId.value = item.id;
  conflito.value = null;
  try {
    if (item.status === "pago") await desfazerPagamento(item);
    else await pagar(item);
  } catch {
    // composable já tratou rollback + toast de falha
  } finally {
    ocupadoId.value = null;
  }
}

function pedirExclusao(item: ItemLancamento) {
  conflito.value = null;
  confirmandoExclusao.value = item;
}

async function confirmarExclusao() {
  const item = confirmandoExclusao.value;
  if (!item || excluindo.value) return;
  excluindo.value = true;
  try {
    await excluir(item.id);
    confirmandoExclusao.value = null;
  } catch (falha) {
    const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    confirmandoExclusao.value = null;
    if (erroApi.code === "lancamento-pago") {
      conflito.value = { falha: erroApi, item };
    } else {
      toast.mostrar(
        erroApi.ehRede || erroApi.status >= 500
          ? "Falha do servidor. Tente novamente em instantes."
          : (erroApi.detail ?? "Não foi possível excluir."),
        "erro",
      );
    }
  } finally {
    excluindo.value = false;
  }
}

/** §7 — ação sugerida pelo `code`: reabilita edição/exclusão. */
async function desfazerPagamentoDoConflito() {
  const alvo = conflito.value?.item;
  if (!alvo || ocupadoId.value !== null) return;
  ocupadoId.value = alvo.id;
  try {
    await desfazerPagamento(alvo);
    conflito.value = null;
    falhaForm.value = null;
  } catch {
    toast.mostrar("Não foi possível desfazer o pagamento.", "erro");
  } finally {
    ocupadoId.value = null;
  }
}

const colunas = ["Lançamento", "Categoria", "Conta", "Data", "Valor e ações"];
const resumoDaTabela = computed(() => `${total.value} lançamentos`);
</script>

<template>
  <div class="space-y-6">
    <!-- §2.5 / G2 — 3 resumos + % de saúde, só de agregados do servidor -->
    <section aria-labelledby="titulo-status-mes">
      <SectionTitle
        id="titulo-status-mes"
        eyebrow="Competência"
        :titulo="formatarCompetenciaBR(m)"
      />

      <div v-if="erroResumo">
        <ErroEstado
          :falha="erroResumo"
          titulo="Não foi possível carregar o resumo"
          @tentar="recarregarResumo"
        />
      </div>

      <div v-else-if="carregandoResumo || !porStatus" class="grid gap-4 sm:grid-cols-3">
        <div
          v-for="n in 3"
          :key="n"
          class="nb-panel rounded-2xl bg-white p-4"
          aria-hidden="true"
        >
          <div class="skeleton mb-5 h-4 w-24" />
          <div class="skeleton h-7 w-32" />
          <div class="skeleton mt-3 h-4 w-36" />
        </div>
        <span v-if="carregandoResumo" class="sr-only" role="status">Carregando resumo…</span>
      </div>

      <div v-else class="animate-rise grid gap-4 sm:grid-cols-3">
        <MetricCard rotulo="Já pagos" :icone="icones.confirmar">
          <template #valor><MoneyValue :centavos="porStatus.pagoCents" /></template>
          <p class="mt-2 text-xs font-medium text-zinc-600">
            {{ porStatus.qtdPago }} lançamentos liquidados
          </p>
        </MetricCard>

        <MetricCard rotulo="A vencer" :icone="icones.calendario" tom="ambar">
          <template #valor><MoneyValue :centavos="porStatus.pendenteCents" /></template>
          <p class="mt-2 text-xs font-medium text-zinc-600">
            {{ porStatus.qtdPendente }} contas pendentes
          </p>
        </MetricCard>

        <MetricCard rotulo="Em dia" :icone="icones.margem" tom="verde">
          <template #valor>{{ saudePercentual }}%</template>
          <p class="mt-2 text-xs font-medium text-zinc-600">{{ notaEmDia }}</p>
        </MetricCard>
      </div>
    </section>

    <!-- Lista -->
    <section aria-labelledby="titulo-lista">
      <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="mb-1 text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
            Movimentação
          </p>
          <h2 id="titulo-lista" class="font-display text-2xl font-bold tracking-tight">
            Lançamentos
          </h2>
          <p class="mt-1 text-xs font-medium text-zinc-600" role="status">
            <span class="font-mono-num font-bold">{{ total }}</span>
            {{ total === 1 ? "lançamento" : "lançamentos" }}
          </p>
        </div>

        <!-- slot de busca/filtros: P1 (SPEC-UI §4.2-4) — no P0 só o CTA -->
        <UiButton variante="dark" @click="abrirNovo">
          <component :is="icones.adicionar" class="h-4 w-4" aria-hidden="true" />
          Novo lançamento
        </UiButton>
      </div>

      <!-- 409 lancamento-pago vindo da lista/exclusão -->
      <div
        v-if="conflito && !modalAberto"
        class="nb-panel mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-3"
        role="alert"
      >
        <p class="text-sm font-bold text-amber-950">
          Lançamento pago não pode ser editado — desfaça o pagamento primeiro.
        </p>
        <UiButton variante="light" :carregando="ocupadoId !== null" @click="desfazerPagamentoDoConflito">
          Desfazer pagamento
        </UiButton>
      </div>

      <UiSkeleton v-if="carregando && itens.length === 0" :linhas="6" />

      <ErroEstado v-else-if="erro && itens.length === 0" :falha="erro" @tentar="carregar" />

      <EmptyState
        v-else-if="itens.length === 0"
        titulo="Nenhum lançamento encontrado."
        descricao="Assim que você registrar o primeiro, ele aparece aqui."
      />

      <template v-else>
        <DataTable
          :colunas="colunas"
          :resumo="resumoDaTabela"
          class="hidden lg:block"
        >
          <LancamentoLinha
            v-for="item in itens"
            :key="item.id"
            :item="item"
            variante="linha"
            :ocupado="ocupadoId === item.id"
            @pagar="alternarPagamento(item)"
            @desfazer="alternarPagamento(item)"
            @editar="abrirEdicao(item)"
            @excluir="pedirExclusao(item)"
          />
        </DataTable>

        <!-- §8-6 — mobile: cards, ações sempre visíveis -->
        <div class="space-y-3 lg:hidden">
          <LancamentoLinha
            v-for="item in itens"
            :key="`mobile-${item.id}`"
            :item="item"
            variante="cartao"
            :ocupado="ocupadoId === item.id"
            @pagar="alternarPagamento(item)"
            @desfazer="alternarPagamento(item)"
            @editar="abrirEdicao(item)"
            @excluir="pedirExclusao(item)"
          />
        </div>

        <div class="mt-5 flex flex-col items-center gap-3">
          <p class="text-xs text-zinc-600">
            Mostrando <span class="font-mono-num font-bold">{{ itens.length }}</span> de
            <span class="font-mono-num font-bold">{{ total }}</span>
          </p>
          <UiButton v-if="temMais" variante="light" :carregando="carregandoMais" @click="carregarMais">
            Carregar mais
          </UiButton>
          <p v-else class="text-[11px] font-medium text-zinc-600">Fim da lista.</p>
        </div>

        <div v-if="erro" class="mt-4">
          <ErroEstado :falha="erro" titulo="Falha ao carregar mais" @tentar="carregarMais" />
        </div>
      </template>
    </section>

    <!-- Modal dirigido por rota -->
    <ModalDialog
      :aberto="modalAberto"
      :titulo="itemEditando ? 'Editar lançamento' : 'Novo lançamento'"
      eyebrow="Ação rápida"
      @fechar="fecharModal"
    >
      <div
        v-if="conflito && modalAberto"
        class="nb-panel mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-3"
        role="alert"
      >
        <p class="text-sm font-bold text-amber-950">
          Lançamento pago não pode ser editado — desfaça o pagamento primeiro.
        </p>
        <UiButton
          variante="light"
          :carregando="ocupadoId !== null"
          @click="desfazerPagamentoDoConflito"
        >
          Desfazer pagamento
        </UiButton>
      </div>

      <LancamentoForm
        v-if="modalAberto"
        :modo="abertoNovo ? 'novo' : 'editar'"
        :item="itemEditando"
        :categorias="catalogos.categorias"
        :contas="catalogos.contas"
        :falha="conflito ? null : falhaForm"
        :salvando="salvando"
        @salvar="aoSalvar"
        @cancelar="fecharModal"
      />

      <p
        v-if="falhaForm?.code === 'registro-duplicado'"
        class="mt-4 rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900"
        role="alert"
      >
        {{ falhaForm.detail ?? "Este lançamento já foi registrado." }}
      </p>
    </ModalDialog>

    <!-- Confirmação de exclusão -->
    <ModalDialog
      :aberto="confirmandoExclusao !== null"
      titulo="Excluir lançamento?"
      eyebrow="Confirmar"
      @fechar="confirmandoExclusao = null"
    >
      <p class="text-sm text-zinc-700">
        O lançamento
        <strong>{{ confirmandoExclusao?.descricao }}</strong> será removido. Esta ação não pode ser
        desfeita.
      </p>
      <div class="mt-6 flex flex-wrap justify-end gap-3">
        <UiButton variante="light" @click="confirmandoExclusao = null">Cancelar</UiButton>
        <UiButton variante="dark" :carregando="excluindo" @click="confirmarExclusao">
          Excluir lançamento
        </UiButton>
      </div>
    </ModalDialog>
  </div>
</template>
