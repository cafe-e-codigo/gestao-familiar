<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  ClassificacaoPreviaExtrato,
  MatchFaturaExtrato,
  MatchLancamentoExtrato,
  PreviaImportacaoExtrato,
  ResultadoImportacaoExtrato,
} from "@orcamento-familiar/contracts";
import { ErroApi } from "@/api/http";
import { contas as apiContas, type ItemConta } from "@/api/modules/contas";
import type { ItemCategoria } from "@/api/modules/categorias";
import { useDate } from "@/composables/useDate";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";
import ModalDialog from "@/components/ui/ModalDialog.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiCheckbox from "@/components/ui/UiCheckbox.vue";
import UiFileDropzone from "@/components/ui/UiFileDropzone.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import UiSwitch from "@/components/ui/UiSwitch.vue";

const props = defineProps<{
  aberto: boolean;
  conta: ItemConta | null;
  categorias: ItemCategoria[];
}>();

const emit = defineEmits<{ fechar: [] }>();
const { formatarBR } = useDate();
const invalidacao = useInvalidacaoStore();
const toast = useToastStore();

type AcaoLinhaExtrato = "importar" | "conciliar" | "ignorar";

interface LinhaEditavel {
  chaveDedup: string;
  data: string;
  tipo: "entrada" | "saida";
  descricao: string;
  valorCents: number;
  categoriaId: number;
  duplicado: boolean;
  classificacao: ClassificacaoPreviaExtrato;
  matchExistente: MatchLancamentoExtrato | null;
  matchFatura: MatchFaturaExtrato | null;
  acao: AcaoLinhaExtrato;
}

const passo = ref<1 | 2 | 3>(1);
const arquivo = ref<File | null>(null);
const jaPago = ref(true);
const carregando = ref(false);
const erro = ref<string | null>(null);

const previa = ref<PreviaImportacaoExtrato | null>(null);
const linhas = ref<LinhaEditavel[]>([]);
const resultado = ref<ResultadoImportacaoExtrato | null>(null);
const saldoAntesConfirmacao = ref<number | null>(null);

watch(
  () => props.aberto,
  (abriu) => {
    if (abriu) {
      passo.value = 1;
      arquivo.value = null;
      jaPago.value = true;
      carregando.value = false;
      erro.value = null;
      previa.value = null;
      linhas.value = [];
      resultado.value = null;
      saldoAntesConfirmacao.value = null;
    }
  },
);

const opcoesCategorias = computed(() =>
  props.categorias.map((c) => ({ valor: c.id, rotulo: c.nome })),
);

const selecionadas = computed(() => linhas.value.filter((l) => l.acao !== "ignorar"));
const linhasParaImportar = computed(() => linhas.value.filter((l) => l.acao === "importar"));
const linhasParaConciliar = computed(() => linhas.value.filter((l) => l.acao === "conciliar"));

const totalEntradasSelecionadas = computed(() =>
  linhasParaImportar.value.filter((l) => l.tipo === "entrada").reduce((s, l) => s + l.valorCents, 0),
);
const totalSaidasSelecionadas = computed(() =>
  linhasParaImportar.value.filter((l) => l.tipo === "saida").reduce((s, l) => s + l.valorCents, 0),
);

const deltaConciliacaoPendentes = computed(() => {
  if (!jaPago.value) return 0;
  let delta = 0;
  for (const l of linhasParaConciliar.value) {
    if (l.matchExistente?.status === "pendente") {
      delta += l.tipo === "entrada" ? l.valorCents : -l.valorCents;
    }
  }
  return delta;
});

const saldoAtualBase = computed(() => {
  if (!props.conta) return 0;
  return jaPago.value ? props.conta.saldoDisponivelCents : props.conta.saldoProjetadoCents;
});

const saldoAposImportacao = computed(
  () =>
    saldoAtualBase.value +
    totalEntradasSelecionadas.value -
    totalSaidasSelecionadas.value +
    deltaConciliacaoPendentes.value,
);

const diferencaSaldoExtrato = computed(() => {
  if (previa.value?.saldoExtratoCents == null) return null;
  return previa.value.saldoExtratoCents - saldoAposImportacao.value;
});

const novoSaldoResultado = computed(() => {
  if (!resultado.value) return saldoAtualBase.value;
  const base = saldoAntesConfirmacao.value ?? saldoAtualBase.value;
  return base + resultado.value.totalEntradasCents - resultado.value.totalSaidasCents;
});

async function gerarPrevia() {
  if (!props.conta || !arquivo.value || carregando.value) return;
  carregando.value = true;
  erro.value = null;
  saldoAntesConfirmacao.value = saldoAtualBase.value;
  try {
    const resp = await apiContas.previaImportacaoExtrato(props.conta.id, arquivo.value);
    previa.value = resp;
    linhas.value = resp.itens.map((item) => {
      const acaoInicial: AcaoLinhaExtrato =
        item.classificacao === "novo"
          ? "importar"
          : item.classificacao === "possivel_duplicata_manual"
            ? "conciliar"
            : "ignorar";
      return {
        chaveDedup: item.chaveDedup,
        data: item.data,
        tipo: item.tipo,
        descricao: item.descricao,
        valorCents: item.valorCents,
        categoriaId: item.categoriaSugeridaId,
        duplicado: item.duplicado,
        classificacao: item.classificacao,
        matchExistente: item.matchExistente ?? null,
        matchFatura: item.matchFatura ?? null,
        acao: acaoInicial,
      };
    });
    passo.value = 2;
  } catch (e) {
    erro.value = e instanceof ErroApi ? (e.detail ?? "Não foi possível ler o extrato.") : "Falha ao processar o arquivo.";
  } finally {
    carregando.value = false;
  }
}

async function confirmar() {
  if (!props.conta || !previa.value || selecionadas.value.length === 0 || carregando.value) return;
  carregando.value = true;
  erro.value = null;
  saldoAntesConfirmacao.value = saldoAtualBase.value;
  try {
    const resp = await apiContas.confirmarImportacaoExtrato(props.conta.id, {
      arquivoHash: previa.value.arquivoHash,
      arquivoNome: previa.value.arquivoNome,
      fonte: previa.value.fonte,
      jaPago: jaPago.value,
      itens: selecionadas.value.map((l) => ({
        chaveDedup: l.chaveDedup,
        data: l.data,
        tipo: l.tipo,
        descricao: l.descricao,
        valorCents: l.valorCents,
        categoriaId: l.categoriaId,
        ...(l.acao === "conciliar" && l.matchExistente ? { conciliarComId: l.matchExistente.id } : {}),
      })),
    });
    resultado.value = resp;
    passo.value = 3;
    invalidacao.invalidar();
    const msgConc = resp.conciliados ? ` e ${resp.conciliados} conciliado(s)` : "";
    toast.mostrar(`${resp.importados} importado(s)${msgConc}.`, "sucesso");
  } catch (e) {
    erro.value = e instanceof ErroApi ? (e.detail ?? "Não foi possível confirmar a importação.") : "Erro ao importar.";
  } finally {
    carregando.value = false;
  }
}

function alternarTodos(marcar: boolean) {
  for (const l of linhas.value) {
    if (l.duplicado) continue;
    if (!marcar) {
      l.acao = "ignorar";
    } else if (l.classificacao === "novo") {
      l.acao = "importar";
    } else if (l.classificacao === "possivel_duplicata_manual") {
      l.acao = "conciliar";
    }
  }
}

function opcoesAcaoLinha(linha: LinhaEditavel) {
  const opcoes: Array<{ valor: AcaoLinhaExtrato; rotulo: string }> = [
    { valor: "ignorar", rotulo: "Ignorar" },
  ];
  if (linha.matchExistente) {
    opcoes.unshift({ valor: "conciliar", rotulo: "Conciliar" });
  }
  if (!linha.duplicado) {
    opcoes.push({ valor: "importar", rotulo: "Importar novo" });
  }
  return opcoes;
}
</script>

<template>
  <ModalDialog
    :aberto="aberto"
    :titulo="conta ? `Importar extrato · ${conta.nome}` : 'Importar extrato'"
    eyebrow="Conciliação bancária"
    @fechar="emit('fechar')"
  >
    <!-- Passo 1: Upload -->
    <div v-if="passo === 1" class="space-y-4">
      <UiFileDropzone
        id="extrato-arquivo-import"
        v-model="arquivo"
        label="Arquivo do extrato (.ofx, .csv ou .xlsx)"
        accept=".ofx,.qfx,.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      />

      <div class="rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-3">
        <UiSwitch
          id="import-extrato-japago"
          v-model="jaPago"
          label="Marcar lançamentos importados como efetivados (pago/recebido)"
        />
        <p class="mt-1 text-[11px] font-medium text-zinc-600">
          Se ativado, os lançamentos já entram imediatamente no saldo disponível da conta.
        </p>
      </div>

      <p
        v-if="erro"
        class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
        role="alert"
      >
        {{ erro }}
      </p>
    </div>

    <!-- Passo 2: Prévia -->
    <div v-else-if="passo === 2 && previa" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-2.5 text-xs">
        <div class="flex flex-wrap items-center gap-3 font-bold">
          <span>Lidos: {{ previa.totalLidos }}</span>
          <span v-if="(previa.totalConciliaveis ?? 0) > 0" class="text-sky-800">
            Conciliáveis: {{ previa.totalConciliaveis }}
          </span>
          <span v-if="(previa.totalFaturasCartao ?? 0) > 0" class="text-purple-800">
            Faturas: {{ previa.totalFaturasCartao }}
          </span>
          <span class="text-amber-800">Duplicados: {{ previa.totalDuplicados }}</span>
          <span class="text-emerald-800">Novas entradas: <MoneyValue :centavos="totalEntradasSelecionadas" tipo="entrada" /></span>
          <span class="text-rose-800">Novas saídas: <MoneyValue :centavos="totalSaidasSelecionadas" tipo="saida" /></span>
        </div>
        <div class="flex gap-2">
          <button type="button" class="text-[11px] font-bold underline" @click="alternarTodos(true)">
            Marcar novos
          </button>
          <button type="button" class="text-[11px] font-bold underline" @click="alternarTodos(false)">
            Desmarcar
          </button>
        </div>
        <div class="mt-1 flex w-full flex-wrap items-center justify-between gap-2 border-t border-zinc-900/15 pt-2 text-xs font-bold">
          <span class="text-zinc-700">
            Saldo atual ({{ jaPago ? "disponível" : "projetado" }}):
            <MoneyValue :centavos="saldoAtualBase" />
          </span>
          <span class="text-zinc-900">
            Saldo após importar:
            <MoneyValue
              :centavos="saldoAposImportacao"
              :tipo="saldoAposImportacao >= 0 ? 'entrada' : 'saida'"
            />
          </span>
          <span v-if="previa.saldoExtratoCents != null" class="text-zinc-700">
            Saldo no extrato:
            <MoneyValue :centavos="previa.saldoExtratoCents" />
          </span>
        </div>
      </div>

      <div
        v-if="diferencaSaldoExtrato !== null && diferencaSaldoExtrato !== 0 && previa.saldoExtratoCents != null"
        class="rounded-xl border-2 border-amber-700 bg-amber-50 px-3.5 py-2 text-xs text-amber-950"
      >
        Saldo após importar difere em
        <strong><MoneyValue :centavos="Math.abs(diferencaSaldoExtrato)" /></strong>
        do saldo oficial do extrato (<strong><MoneyValue :centavos="previa.saldoExtratoCents" /></strong>).
        Verifique o saldo inicial da conta ou movimentações anteriores.
      </div>

      <div class="max-h-80 space-y-2 overflow-y-auto pr-1">
        <div
          v-for="linha in linhas"
          :key="linha.chaveDedup"
          class="flex flex-col gap-2 rounded-xl border-2 p-3 sm:flex-row sm:items-center sm:justify-between"
          :class="
            linha.acao === 'ignorar'
              ? 'border-zinc-300 bg-zinc-50/70 opacity-75'
              : linha.acao === 'conciliar'
                ? 'border-sky-700 bg-sky-50/50'
                : 'border-zinc-900 bg-white'
          "
        >
          <div class="flex min-w-0 items-start gap-2.5">
            <UiCheckbox
              :model-value="linha.acao !== 'ignorar'"
              :disabled="linha.duplicado"
              :aria-label="`Incluir ${linha.descricao}`"
              @update:model-value="(v) => (linha.acao = v ? (linha.matchExistente ? 'conciliar' : 'importar') : 'ignorar')"
            />
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span
                  class="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                  :class="linha.tipo === 'entrada' ? 'bg-emerald-200 text-emerald-950' : 'bg-rose-200 text-rose-950'"
                >
                  {{ linha.tipo === "entrada" ? "Entrada" : "Saída" }}
                </span>
                <span class="font-mono-num text-[11px] font-bold text-zinc-600">
                  {{ formatarBR(linha.data) }}
                </span>
                <span
                  v-if="linha.classificacao === 'duplicado'"
                  class="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-950"
                >
                  Já importado
                </span>
                <span
                  v-else-if="linha.classificacao === 'pagamento_fatura' && linha.matchFatura"
                  class="rounded bg-purple-200 px-1.5 py-0.5 text-[10px] font-bold text-purple-950"
                >
                  Fatura {{ linha.matchFatura.cartaoNome }} ({{ linha.matchFatura.competencia }})
                </span>
                <span
                  v-else-if="linha.classificacao === 'possivel_duplicata_manual' && linha.matchExistente"
                  class="rounded bg-sky-200 px-1.5 py-0.5 text-[10px] font-bold text-sky-950"
                >
                  Manual: {{ linha.matchExistente.descricao }} ({{ formatarBR(linha.matchExistente.data) }})
                </span>
              </div>
              <p class="mt-0.5 truncate text-xs font-bold text-zinc-950">{{ linha.descricao }}</p>
            </div>
          </div>

          <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:justify-end">
            <div v-if="!linha.duplicado" class="w-32">
              <UiSelect
                :model-value="linha.acao"
                :opcoes="opcoesAcaoLinha(linha)"
                aria-label="Ação na importação"
                @update:model-value="(v) => (linha.acao = v as AcaoLinhaExtrato)"
              />
            </div>
            <div v-if="linha.acao === 'importar'" class="w-36">
              <UiSelect
                :model-value="linha.categoriaId"
                :opcoes="opcoesCategorias"
                aria-label="Categoria"
                @update:model-value="(v) => (linha.categoriaId = Number(v))"
              />
            </div>
            <MoneyValue
              :centavos="linha.valorCents"
              :tipo="linha.tipo"
              class="text-xs font-bold"
            />
          </div>
        </div>
      </div>

      <p
        v-if="erro"
        class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
        role="alert"
      >
        {{ erro }}
      </p>
    </div>

    <!-- Passo 3: Resultado -->
    <div v-else-if="passo === 3 && resultado" class="space-y-3 py-4 text-center">
      <p class="font-display text-2xl font-bold text-emerald-900">Importação concluída!</p>
      <p class="text-sm font-medium text-zinc-700">
        <strong>{{ resultado.importados }}</strong> adicionado(s),
        <strong>{{ resultado.conciliados ?? 0 }}</strong> conciliado(s) e
        <strong>{{ resultado.ignoradosDuplicados }}</strong> duplicado(s) ignorado(s).
      </p>
      <div class="flex justify-center gap-4 text-xs font-bold">
        <span>Entradas: <MoneyValue :centavos="resultado.totalEntradasCents" tipo="entrada" /></span>
        <span>Saídas: <MoneyValue :centavos="resultado.totalSaidasCents" tipo="saida" /></span>
      </div>
      <div class="mx-auto inline-flex items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-4 py-2 text-xs font-bold">
        <span class="text-zinc-700">Novo saldo ({{ jaPago ? "disponível" : "projetado" }}):</span>
        <MoneyValue
          :centavos="novoSaldoResultado"
          :tipo="novoSaldoResultado >= 0 ? 'entrada' : 'saida'"
        />
      </div>
    </div>

    <template #footer>
      <div v-if="passo === 1" class="flex justify-end gap-3">
        <UiButton variante="light" @click="emit('fechar')">Cancelar</UiButton>
        <UiButton
          variante="dark"
          :disabled="!arquivo"
          :carregando="carregando"
          @click="gerarPrevia"
        >
          Continuar
        </UiButton>
      </div>
      <div v-else-if="passo === 2" class="flex justify-between gap-3">
        <UiButton variante="light" @click="passo = 1">Voltar</UiButton>
        <UiButton
          variante="dark"
          :disabled="selecionadas.length === 0"
          :carregando="carregando"
          @click="confirmar"
        >
          Importar ({{ selecionadas.length }})
        </UiButton>
      </div>
      <div v-else class="flex justify-end">
        <UiButton variante="dark" @click="emit('fechar')">Concluir</UiButton>
      </div>
    </template>
  </ModalDialog>
</template>
