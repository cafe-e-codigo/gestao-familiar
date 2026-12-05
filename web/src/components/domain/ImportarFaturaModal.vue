<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  PreviaImportacaoResposta,
  ResultadoImportacao,
} from "@orcamento-familiar/contracts";
import { ErroApi } from "@/api/http";
import { cartoes as apiCartoes, type ItemCartao } from "@/api/modules/cartoes";
import type { ItemCategoria } from "@/api/modules/categorias";
import { calcularCicloFatura } from "@/composables/useCicloCartao";
import { useDate } from "@/composables/useDate";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";
import ModalDialog from "@/components/ui/ModalDialog.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiCheckbox from "@/components/ui/UiCheckbox.vue";
import UiField from "@/components/ui/UiField.vue";
import UiFileDropzone from "@/components/ui/UiFileDropzone.vue";
import UiInput from "@/components/ui/UiInput.vue";
import UiSelect from "@/components/ui/UiSelect.vue";

const props = defineProps<{
  aberto: boolean;
  cartao: ItemCartao | null;
  competenciaInicial: string;
  categorias: ItemCategoria[];
}>();

const emit = defineEmits<{ fechar: [] }>();
const { formatarBR, hojeCalendario } = useDate();
const invalidacao = useInvalidacaoStore();
const toast = useToastStore();

interface LinhaEditavel {
  chaveDedup: string;
  data: string;
  descricao: string;
  valorCents: number;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
  cartaoTipo: string | null;
  cartaoFinal: string | null;
  categoriaId: number;
  duplicado: boolean;
  atualizavel: boolean;
  incluir: boolean;
}

const passo = ref<1 | 2 | 3>(1);
const competencia = ref(props.competenciaInicial);
const dataVencimento = ref("");
const arquivo = ref<File | null>(null);
const senhaPdf = ref("");
const carregando = ref(false);
const erro = ref<string | null>(null);

const previa = ref<PreviaImportacaoResposta | null>(null);
const linhas = ref<LinhaEditavel[]>([]);
const abaSelecionada = ref("");
const colData = ref("");
const colDescricao = ref("");
const colValor = ref("");
const colParcela = ref("__nenhuma__");
const colTipoCartao = ref("__nenhuma__");
const colNumCartao = ref("__nenhuma__");
const resultado = ref<ResultadoImportacao | null>(null);

const hintCiclo = computed(() => {
  if (!props.cartao || !/^\d{4}-\d{2}$/.test(competencia.value)) return undefined;
  const hoje = hojeCalendario();
  const ciclo = calcularCicloFatura(
    competencia.value,
    props.cartao.diaFechamento,
    hoje,
    dataVencimento.value || null,
  );
  return ciclo.fechada
    ? `Fechou em ${formatarBR(ciclo.dataFechamento)}`
    : `Fecha em ${formatarBR(ciclo.dataFechamento)}`;
});

watch(
  () => props.aberto,
  (abriu) => {
    if (abriu) {
      passo.value = 1;
      competencia.value = props.competenciaInicial;
      dataVencimento.value = "";
      arquivo.value = null;
      senhaPdf.value = "";
      erro.value = null;
      previa.value = null;
      linhas.value = [];
      resultado.value = null;
    }
  },
);

watch(arquivo, () => {
  erro.value = null;
});

const opcoesColunas = computed(() =>
  (previa.value?.colunasDisponiveis ?? []).map((c) => ({ valor: c, rotulo: c })),
);
const opcoesColunasOpcionais = computed(() => [
  { valor: "__nenhuma__", rotulo: "Não usar" },
  ...opcoesColunas.value,
]);
const opcoesCategorias = computed(() =>
  props.categorias.map((c) => ({ valor: c.id, rotulo: c.nome })),
);

const fallbackCatId = computed(() => props.categorias[0]?.id ?? 1);

async function gerarPrevia(comMapeamento = false) {
  if (!props.cartao || !arquivo.value || carregando.value) return;
  carregando.value = true;
  erro.value = null;
  try {
    const resp = await apiCartoes.previaImportacao(props.cartao.id, {
      arquivo: arquivo.value,
      competencia: competencia.value,
      senhaPdf: senhaPdf.value || undefined,
      aba: comMapeamento && abaSelecionada.value ? abaSelecionada.value : undefined,
      colunaData: comMapeamento && colData.value ? colData.value : undefined,
      colunaDescricao: comMapeamento && colDescricao.value ? colDescricao.value : undefined,
      colunaValor: comMapeamento && colValor.value ? colValor.value : undefined,
      colunaParcela: comMapeamento && colParcela.value ? colParcela.value : undefined,
      colunaTipoCartao: comMapeamento && colTipoCartao.value ? colTipoCartao.value : undefined,
      colunaNumCartao: comMapeamento && colNumCartao.value ? colNumCartao.value : undefined,
    });
    previa.value = resp;
    competencia.value = resp.competencia;
    if (resp.dataVencimentoDetectada) {
      dataVencimento.value = resp.dataVencimentoDetectada;
    } else if (!dataVencimento.value) {
      dataVencimento.value = `${resp.competencia}-10`;
    }
    abaSelecionada.value = resp.abasDisponiveis[0] ?? "";
    colData.value = resp.mapeamentoUsado?.colunaData ?? "";
    colDescricao.value = resp.mapeamentoUsado?.colunaDescricao ?? "";
    colValor.value = resp.mapeamentoUsado?.colunaValor ?? "";
    colParcela.value = resp.mapeamentoUsado?.colunaParcela ?? "__nenhuma__";
    colTipoCartao.value = resp.mapeamentoUsado?.colunaTipoCartao ?? "__nenhuma__";
    colNumCartao.value = resp.mapeamentoUsado?.colunaNumCartao ?? "__nenhuma__";

    linhas.value = resp.itens.map((item) => ({
      chaveDedup: item.chaveDedup,
      data: item.data,
      descricao: item.descricao,
      valorCents: item.valorCents,
      parcelaAtual: item.parcelaAtual,
      parcelaTotal: item.parcelaTotal,
      cartaoTipo: item.cartaoTipo ?? null,
      cartaoFinal: item.cartaoFinal ?? null,
      categoriaId: item.categoriaSugeridaId ?? fallbackCatId.value,
      duplicado: item.duplicado,
      atualizavel: item.atualizavel ?? false,
      incluir: !item.duplicado || Boolean(item.atualizavel),
    }));
    passo.value = 2;
  } catch (falha) {
    erro.value =
      falha instanceof ErroApi
        ? (falha.detail ?? "Falha ao processar o arquivo da fatura.")
        : "Não foi possível enviar o arquivo.";
  } finally {
    carregando.value = false;
  }
}

const selecionadas = computed(() =>
  linhas.value.filter((l) => l.incluir && (!l.duplicado || l.atualizavel)),
);
const qtdNovas = computed(() => linhas.value.filter((l) => !l.duplicado).length);
const qtdAtualizaveis = computed(() => linhas.value.filter((l) => l.atualizavel).length);
const qtdIgnoradas = computed(() => linhas.value.filter((l) => l.duplicado && !l.atualizavel).length);
const qtdParcelados = computed(
  () =>
    linhas.value.filter(
      (l) => l.parcelaAtual !== null && l.parcelaTotal !== null && l.parcelaTotal > 1,
    ).length,
);
const totalSelecionadoCents = computed(() =>
  selecionadas.value.reduce((s, l) => s + l.valorCents, 0),
);

async function confirmar() {
  if (
    !props.cartao ||
    !previa.value ||
    selecionadas.value.length === 0 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dataVencimento.value) ||
    carregando.value
  ) {
    return;
  }
  carregando.value = true;
  erro.value = null;
  try {
    const res = await apiCartoes.confirmarImportacao(props.cartao.id, {
      arquivoHash: previa.value.arquivoHash,
      arquivoNome: previa.value.arquivoNome,
      fonte: previa.value.fonte,
      competencia: previa.value.competencia,
      dataVencimento: dataVencimento.value,
      itens: selecionadas.value.map((l) => ({
        chaveDedup: l.chaveDedup,
        data: l.data,
        descricao: l.descricao,
        valorCents: l.valorCents,
        categoriaId: l.categoriaId,
        parcelaAtual: l.parcelaAtual,
        parcelaTotal: l.parcelaTotal,
        cartaoTipo: l.cartaoTipo,
        cartaoFinal: l.cartaoFinal,
      })),
    });
    resultado.value = res;
    passo.value = 3;
    invalidacao.invalidar();
    const partesToast = [];
    if (res.linhasNovas > 0) partesToast.push(`${res.linhasNovas} importada(s)`);
    if (res.linhasAtualizadas > 0) partesToast.push(`${res.linhasAtualizadas} atualizada(s)`);
    toast.mostrar(
      partesToast.length > 0 ? partesToast.join(" · ") : "Nenhuma alteração aplicada.",
      "sucesso",
    );
  } catch (falha) {
    erro.value =
      falha instanceof ErroApi
        ? (falha.detail ?? "Não foi possível gravar os lançamentos.")
        : "Falha ao confirmar importação.";
  } finally {
    carregando.value = false;
  }
}
</script>

<template>
  <ModalDialog
    :aberto="aberto"
    :titulo="cartao ? `Importar fatura · ${cartao.nome}` : 'Importar fatura'"
    eyebrow="Fatura PDF / XLSX / CSV"
    @fechar="emit('fechar')"
  >
    <!-- Passo 1: Upload -->
    <div v-if="passo === 1" class="space-y-4">
      <UiField id="imp-comp" label="Competência da fatura (AAAA-MM)" :hint="hintCiclo">
        <UiInput id="imp-comp" v-model="competencia" type="month" />
      </UiField>

      <UiField
        id="imp-arq"
        label="Arquivo da fatura (.pdf, .xlsx ou .csv)"
        hint="Máximo 10 MB. Processado em memória sem gravar o arquivo."
      >
        <UiFileDropzone
          id="imp-arq"
          v-model="arquivo"
          accept=".pdf,.xlsx,.csv,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        />
      </UiField>

      <UiField
        id="imp-senha"
        label="Senha do PDF"
        opcional
        hint="Ex.: dígitos do CPF. Deixe vazio se não tiver senha."
      >
        <UiInput
          id="imp-senha"
          v-model="senhaPdf"
          type="password"
          autocomplete="off"
          placeholder="Deixe vazio se não tiver senha"
        />
      </UiField>

      <p
        v-if="erro"
        class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
        role="alert"
      >
        {{ erro }}
      </p>
    </div>

    <!-- Passo 2: Prévia & Conciliação -->
    <div v-else-if="passo === 2 && previa" class="space-y-4">
      <div
        v-if="(previa.fonte === 'xlsx' || previa.fonte === 'csv') && previa.colunasDisponiveis.length > 0"
        class="rounded-xl border-2 border-zinc-900 bg-[#f2ede1] p-3 text-xs"
      >
        <p class="mb-2 font-bold">
          Mapeamento de colunas ({{ previa.colunasDisponiveis.length }} colunas detectadas)
        </p>
        <div class="grid gap-2.5 sm:grid-cols-3">
          <div>
            <p class="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">Data</p>
            <UiSelect
              :model-value="colData"
              :opcoes="opcoesColunas"
              placeholder="Data…"
              compacto
              aria-label="Coluna de data"
              @update:model-value="(v) => (colData = String(v))"
            />
          </div>
          <div>
            <p class="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">Descrição</p>
            <UiSelect
              :model-value="colDescricao"
              :opcoes="opcoesColunas"
              placeholder="Descrição…"
              compacto
              aria-label="Coluna de descrição"
              @update:model-value="(v) => (colDescricao = String(v))"
            />
          </div>
          <div>
            <p class="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">Valor</p>
            <UiSelect
              :model-value="colValor"
              :opcoes="opcoesColunas"
              placeholder="Valor…"
              compacto
              aria-label="Coluna de valor"
              @update:model-value="(v) => (colValor = String(v))"
            />
          </div>
          <div>
            <p class="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
              Parcelamento (opcional)
            </p>
            <UiSelect
              :model-value="colParcela"
              :opcoes="opcoesColunasOpcionais"
              placeholder="Não usar"
              compacto
              aria-label="Coluna de parcelamento"
              @update:model-value="(v) => (colParcela = String(v))"
            />
          </div>
          <div>
            <p class="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
              Tipo do cartão (opcional)
            </p>
            <UiSelect
              :model-value="colTipoCartao"
              :opcoes="opcoesColunasOpcionais"
              placeholder="Não usar"
              compacto
              aria-label="Coluna de tipo do cartão"
              @update:model-value="(v) => (colTipoCartao = String(v))"
            />
          </div>
          <div>
            <p class="mb-1 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
              Número do cartão (opcional)
            </p>
            <UiSelect
              :model-value="colNumCartao"
              :opcoes="opcoesColunasOpcionais"
              placeholder="Não usar"
              compacto
              aria-label="Coluna de número do cartão"
              @update:model-value="(v) => (colNumCartao = String(v))"
            />
          </div>
        </div>
        <div class="mt-2.5 flex justify-end">
          <UiButton variante="light" class="text-xs" :carregando="carregando" @click="gerarPrevia(true)">
            Reprocessar colunas
          </UiButton>
        </div>
      </div>

      <UiField
        id="imp-vencimento"
        label="Data de vencimento da fatura"
        :hint="
          previa.dataVencimentoDetectada
            ? 'Detectado automaticamente no arquivo da fatura (ajuste se necessário).'
            : 'Informe a data exata de vencimento desta fatura.'
        "
      >
        <UiInput id="imp-vencimento" v-model="dataVencimento" type="date" required />
      </UiField>

      <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <span>
          {{ qtdNovas }} nova(s)
          <template v-if="qtdAtualizaveis > 0"> · {{ qtdAtualizaveis }} para atualizar</template>
          · {{ qtdIgnoradas }} já atualizada(s)
          <template v-if="qtdParcelados > 0"> · {{ qtdParcelados }} parcelada(s)</template>
        </span>
        <span>Total selecionado: <MoneyValue :centavos="totalSelecionadoCents" /></span>
      </div>

      <div
        v-if="previa.itens.length > 0 && qtdNovas === 0 && qtdAtualizaveis === 0"
        class="rounded-xl border-2 border-zinc-900 bg-[#a7f3d0] p-3 text-xs font-bold text-emerald-950"
      >
        Fatura já está atualizada — todas as compras deste arquivo já foram importadas anteriormente.
      </div>

      <div v-if="linhas.length === 0" class="rounded-xl border-2 border-zinc-900 bg-amber-50 p-4 text-xs font-medium">
        Nenhuma compra reconhecida automaticamente. Se for Excel, ajuste o mapeamento de colunas acima.
      </div>

      <div v-else class="max-h-72 space-y-2 overflow-y-auto pr-1">
        <div
          v-for="linha in linhas"
          :key="linha.chaveDedup"
          class="flex flex-col gap-2 rounded-xl border-2 border-zinc-900 bg-white p-3 text-xs sm:flex-row sm:items-center"
          :class="{ 'opacity-60': !linha.incluir }"
        >
          <UiCheckbox
            v-model="linha.incluir"
            :disabled="linha.duplicado && !linha.atualizavel"
            :aria-label="`Incluir ${linha.descricao}`"
          />
          <div class="min-w-0 flex-1">
            <p class="truncate font-bold">
              {{ linha.descricao }}
              <span
                v-if="linha.atualizavel"
                class="ml-1 rounded bg-[#bae6fd] px-1.5 py-0.5 text-[10px] font-bold text-sky-950"
              >
                Atualizar dados
              </span>
              <span
                v-else-if="linha.duplicado"
                class="ml-1 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-950"
              >
                Já importado
              </span>
            </p>
            <p class="text-[11px] text-zinc-600">
              {{ formatarBR(linha.data) }}
              <span
                v-if="linha.parcelaAtual && linha.parcelaTotal"
                class="ml-1 inline-flex items-center rounded border border-zinc-900/40 px-1.5 py-0.2 text-[10px] font-bold"
                :class="
                  linha.parcelaAtual === linha.parcelaTotal
                    ? 'bg-[#a7f3d0] text-emerald-950'
                    : 'bg-[#e9d5ff] text-purple-950'
                "
              >
                Parcela {{ linha.parcelaAtual }}/{{ linha.parcelaTotal }}
                <template v-if="linha.parcelaAtual === linha.parcelaTotal"> · última</template>
                <template v-else> · faltam {{ linha.parcelaTotal - linha.parcelaAtual }}</template>
              </span>
              <span
                v-if="linha.cartaoTipo || linha.cartaoFinal"
                class="ml-1 inline-block rounded border border-zinc-900/40 bg-[#faf7f0] px-1.5 py-0.2 font-semibold text-zinc-800"
              >
                {{ [linha.cartaoTipo, linha.cartaoFinal ? `••${linha.cartaoFinal}` : null].filter(Boolean).join(" · ") }}
              </span>
            </p>
          </div>
          <div class="w-full sm:w-44">
            <UiSelect
              :model-value="linha.categoriaId"
              :opcoes="opcoesCategorias"
              compacto
              searchable
              :aria-label="`Categoria de ${linha.descricao}`"
              @update:model-value="(v) => (linha.categoriaId = Number(v))"
            />
          </div>
          <span class="shrink-0 font-mono-num font-bold">
            <MoneyValue :centavos="linha.valorCents" />
          </span>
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

    <!-- Passo 3: Resumo -->
    <div v-else-if="passo === 3 && resultado" class="space-y-4 text-center">
      <p class="font-display text-2xl">Fatura processada com sucesso!</p>
      <p class="text-sm text-zinc-700">
        <strong>{{ resultado.linhasNovas }}</strong> adicionada(s),
        <strong>{{ resultado.linhasAtualizadas }}</strong> atualizada(s) e
        <strong>{{ resultado.linhasIgnoradas }}</strong> ignorada(s).
      </p>
    </div>

    <template #footer>
      <div v-if="passo === 1" class="flex justify-end gap-3">
        <UiButton variante="light" @click="emit('fechar')">Cancelar</UiButton>
        <UiButton
          variante="dark"
          :bloqueado="!arquivo"
          :carregando="carregando"
          @click="gerarPrevia(false)"
        >
          Analisar fatura
        </UiButton>
      </div>
      <div v-else-if="passo === 2 && previa" class="flex flex-wrap justify-between gap-3">
        <UiButton variante="light" @click="passo = 1">Voltar</UiButton>
        <UiButton
          variante="green"
          :bloqueado="selecionadas.length === 0"
          :carregando="carregando"
          @click="confirmar"
        >
          {{
            qtdNovas === 0 && qtdAtualizaveis > 0
              ? `Atualizar ${selecionadas.length} compra(s)`
              : `Importar ${selecionadas.length} compra(s)`
          }}
        </UiButton>
      </div>
      <div v-else-if="passo === 3 && resultado" class="flex justify-end">
        <UiButton variante="dark" @click="emit('fechar')">Concluir</UiButton>
      </div>
    </template>
  </ModalDialog>
</template>
