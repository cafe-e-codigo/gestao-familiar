<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { ErroApi } from "@/api/http";
import type {
  EdicaoLancamento,
  EntradaLancamento,
  EscopoSerieLancamento,
  ItemLancamento,
} from "@/api/modules/lancamentos";
import type { ItemCategoria } from "@/api/modules/categorias";
import type { ItemConta } from "@/api/modules/contas";
import { useDate } from "@/composables/useDate";
import UiButton from "@/components/ui/UiButton.vue";
import UiField from "@/components/ui/UiField.vue";
import UiInput from "@/components/ui/UiInput.vue";
import UiMoneyInput from "@/components/ui/UiMoneyInput.vue";
import UiRadioGroup from "@/components/ui/UiRadioGroup.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import UiSwitch from "@/components/ui/UiSwitch.vue";

/**
 * SPEC-PROD §3-2 — modal com DATA EDITÁVEL (default hoje) e tipo fixado
 * ANTES de valor/descrição (cinemategrafia).
 *
 * - Estado local (`ref`), nunca store de dados de formulário (SPEC-UI §5.1-4);
 * - parse de moeda só aqui, via `useMoney().paraCentavos` (INV-A.4);
 * - erros de campo vêm do `errors[]` do RFC 9457 (SPEC-UI §7), ligados por
 *   `aria-describedby` + `aria-invalid` (A7);
 * - transferência: UI nasce no P1 (SPEC-UI §2.5), então o toggle é só
 *   Saída/Entrada e o form só é aberto para tipos editáveis no P0.
 */
const props = withDefaults(
  defineProps<{
    modo: "novo" | "editar";
    item?: ItemLancamento | null;
    categorias: ItemCategoria[];
    contas: ItemConta[];
    falha?: ErroApi | null;
    salvando?: boolean;
    formId?: string;
    ocultarAcoes?: boolean;
  }>(),
  { item: null, falha: null, salvando: false, formId: undefined, ocultarAcoes: false },
);

const emit = defineEmits<{
  salvar: [entrada: EntradaLancamento | EdicaoLancamento];
  cancelar: [];
}>();

const { hojeCalendario } = useDate();

const tipo = ref<"entrada" | "saida">(props.item?.tipo === "entrada" ? "entrada" : "saida");
const descricao = ref(props.item?.descricao ?? "");
const valorCents = ref<number | null>(props.item ? props.item.valorCents : null);
const categoriaId = ref<number | null>(props.item?.categoria?.id ?? null);
const contaId = ref<number | null>(props.item?.conta?.id ?? null);
const dataVencimento = ref(props.item?.dataVencimento ?? props.item?.data ?? hojeCalendario());
const data = ref(props.item?.data ?? hojeCalendario());
const repeticao = ref<"unico" | "recorrente" | "parcelado">("unico");
const quantidadeRepeticoesTexto = ref("2");
const modoValorParcelado = ref<"total" | "parcela">("total");
const escopo = ref<EscopoSerieLancamento>("unico");
const jaPago = ref(false);

watch(
  () => props.item,
  (item) => {
    tipo.value = item?.tipo === "entrada" ? "entrada" : "saida";
    descricao.value = item?.descricao ?? "";
    valorCents.value = item ? item.valorCents : null;
    categoriaId.value = item?.categoria?.id ?? null;
    contaId.value = item?.conta?.id ?? null;
    dataVencimento.value = item?.dataVencimento ?? item?.data ?? hojeCalendario();
    data.value = item?.data ?? hojeCalendario();
    repeticao.value = "unico";
    quantidadeRepeticoesTexto.value = "2";
    modoValorParcelado.value = "total";
    escopo.value = "unico";
    jaPago.value = false;
    erros.value = {};
  },
);

const erros = ref<Record<string, string>>({});
const descricaoRef = ref<InstanceType<typeof UiInput> | null>(null);

const opcoesTipoLancamento = [
  { valor: "saida", rotulo: "− Saída", tom: "rose" as const },
  { valor: "entrada", rotulo: "+ Entrada", tom: "mint" as const },
];
const opcoesRepeticao = [
  { valor: "unico", rotulo: "Único" },
  { valor: "recorrente", rotulo: "Mensal" },
  { valor: "parcelado", rotulo: "Parcelado" },
];
const opcoesModoParcelado = [
  { valor: "total", rotulo: "Valor total (dividir)" },
  { valor: "parcela", rotulo: "Valor da parcela" },
];
const opcoesEscopoSerie = [
  { valor: "unico", rotulo: "Só este lançamento" },
  { valor: "proximos", rotulo: "Este e os próximos pendentes" },
];
const rotuloJaPago = computed(() =>
  tipo.value === "entrada" ? "Já foi recebido" : "Já foi pago",
);
const dicaJaPago = computed(() => {
  if (repeticao.value === "unico") {
    return tipo.value === "entrada"
      ? "Soma imediatamente no saldo disponível da conta."
      : "Desconta imediatamente do saldo disponível da conta.";
  }
  return tipo.value === "entrada"
    ? "Marca apenas a 1ª ocorrência como recebida."
    : "Marca apenas a 1ª parcela/ocorrência como paga.";
});
const formatadorBrl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const quantidadeRepeticoesNum = computed(() => {
  const n = Number(quantidadeRepeticoesTexto.value);
  return Number.isInteger(n) ? n : 0;
});
const resumoParcelamento = computed(() => {
  if (props.modo !== "novo" || repeticao.value !== "parcelado") return "";
  const centavos = valorCents.value;
  const qtd = quantidadeRepeticoesNum.value;
  if (!centavos || centavos <= 0 || qtd < 2 || qtd > 120) return "";
  if (modoValorParcelado.value === "parcela") {
    return `${qtd}x de ${formatadorBrl.format(centavos / 100)} · Total: ${formatadorBrl.format((centavos * qtd) / 100)}`;
  }
  const porParcela = centavos / qtd / 100;
  return `${qtd}x de aprox. ${formatadorBrl.format(porParcela)} · Total: ${formatadorBrl.format(centavos / 100)}`;
});
const opcoesCategorias = computed(() =>
  props.categorias.map((c) => ({ valor: c.id, rotulo: c.nome })),
);
const opcoesContas = computed(() =>
  props.contas.map((c) => ({ valor: c.id, rotulo: c.nome })),
);

const errosDeServidor = computed(() => {
  const mapa: Record<string, string> = {};
  for (const campo of props.falha?.errosCampo ?? []) {
    mapa[campo.field] = campo.message;
  }
  return mapa;
});

function validar(): boolean {
  const encontrados: Record<string, string> = {};

  if (!descricao.value.trim()) encontrados.descricao = "Informe uma descrição.";
  else if (descricao.value.trim().length > 120)
    encontrados.descricao = "Máximo de 120 caracteres.";
  if (!contaId.value) encontrados.contaId = "Selecione a conta.";
  if (!categoriaId.value) encontrados.categoriaId = "Selecione a categoria.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataVencimento.value))
    encontrados.dataVencimento = "Informe a data de vencimento no formato dia/mês/ano.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.value))
    encontrados.data = "Informe a data do lançamento no formato dia/mês/ano.";
  if (valorCents.value === null || valorCents.value <= 0)
    encontrados.valorCents = "Informe um valor maior que zero (ex.: 486,32).";
  if (props.modo === "novo" && repeticao.value !== "unico") {
    const qtd = quantidadeRepeticoesNum.value;
    if (qtd < 2 || qtd > 120) {
      encontrados.quantidadeRepeticoes = "Informe uma quantidade entre 2 e 120.";
    }
    const centavos = valorCents.value;
    if (
      repeticao.value === "parcelado" &&
      modoValorParcelado.value === "total" &&
      centavos !== null &&
      qtd >= 2 &&
      centavos < qtd
    ) {
      encontrados.valorCents = "O valor total deve ser de pelo menos 1 centavo por parcela.";
    }
  }

  erros.value = encontrados;
  return Object.keys(encontrados).length === 0;
}

async function submeter() {
  if (!validar()) {
    await nextTick();
    document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
    return;
  }

  const conta = contaId.value;
  const categoria = categoriaId.value;
  const centavos = valorCents.value;
  if (conta === null || categoria === null || centavos === null || centavos <= 0) return;

  const base = {
    tipo: tipo.value,
    descricao: descricao.value.trim(),
    valorCents: centavos,
    data: data.value,
    dataVencimento: dataVencimento.value,
    contaId: conta,
    categoriaId: categoria,
  };

  if (props.modo === "editar") {
    const edicao: EdicaoLancamento = props.item?.serieId
      ? { ...base, escopo: escopo.value }
      : base;
    emit("salvar", edicao);
    return;
  }

  const entrada: EntradaLancamento = {
    ...(repeticao.value === "unico"
      ? base
      : repeticao.value === "recorrente"
        ? {
            ...base,
            repeticao: "recorrente",
            quantidadeRepeticoes: quantidadeRepeticoesNum.value,
          }
        : {
            ...base,
            repeticao: "parcelado",
            quantidadeRepeticoes: quantidadeRepeticoesNum.value,
            modoValorParcelado: modoValorParcelado.value,
          }),
    ...(jaPago.value ? { jaPago: true } : {}),
  };

  emit("salvar", entrada);
}

/** Espelha `errors[]` do 400 do servidor nos campos, em tempo real. */
function erroDe(campo: string): string | undefined {
  return errosDeServidor.value[campo] ?? erros.value[campo];
}

function aoCancelar() {
  emit("cancelar");
}

/** 400 sem `errors[]` / 409 / 5xx — mensagem genérica inline no form (SPEC-UI §7). */
const mostrarErroGeral = computed(() => {
  if (!props.falha) return "";
  const temErroDeCampo =
    props.falha.errosCampo.length > 0 || Object.keys(erros.value).length > 0;
  if (temErroDeCampo) return "";
  if (props.falha.ehRede || props.falha.status >= 500)
    return "Falha do servidor. Tente novamente em instantes.";
  return props.falha.detail ?? "Não foi possível salvar.";
});

onMounted(() => {
  void nextTick(() => descricaoRef.value?.focus());
});
</script>

<template>
  <form :id="props.formId" novalidate class="space-y-4" @submit.prevent="submeter">
    <!-- Tipo primeiro (SPEC-PROD §4: tipo antes de valor/descrição) -->
    <UiRadioGroup
      :model-value="tipo"
      :opcoes="opcoesTipoLancamento"
      variante="pills"
      :colunas="2"
      aria-label="Tipo do lançamento"
      @update:model-value="(v) => (tipo = v as 'entrada' | 'saida')"
    />

    <UiField
      id="lancamento-descricao"
      label="Descrição"
      :erro="erroDe('descricao')"
      erro-id="erro-descricao"
    >
      <UiInput
        id="lancamento-descricao"
        ref="descricaoRef"
        v-model="descricao"
        type="text"
        :maxlength="120"
        autocomplete="off"
        required
        :erro="erroDe('descricao')"
        erro-id="erro-descricao"
      />
    </UiField>

    <UiField
      id="lancamento-valor"
      label="Valor"
      :erro="erroDe('valorCents')"
      erro-id="erro-valor"
    >
      <UiMoneyInput
        id="lancamento-valor"
        v-model="valorCents"
        required
        :erro="erroDe('valorCents')"
        erro-id="erro-valor"
      />
    </UiField>

    <div class="grid gap-4 sm:grid-cols-2">
      <UiField
        id="lancamento-categoria"
        label="Categoria"
        :erro="erroDe('categoriaId')"
        erro-id="erro-categoria"
      >
        <UiSelect
          id="lancamento-categoria"
          :model-value="categoriaId"
          :opcoes="opcoesCategorias"
          searchable
          :erro="erroDe('categoriaId')"
          erro-id="erro-categoria"
          @update:model-value="(v) => (categoriaId = Number(v))"
        />
      </UiField>

      <div>
        <UiField
          id="lancamento-conta"
          label="Conta"
          :erro="erroDe('contaId')"
          erro-id="erro-conta"
        >
          <UiSelect
            id="lancamento-conta"
            :model-value="contaId"
            :opcoes="opcoesContas"
            searchable
            :erro="erroDe('contaId')"
            erro-id="erro-conta"
            @update:model-value="(v) => (contaId = Number(v))"
          />
        </UiField>
        <p v-if="!erroDe('contaId') && props.contas.length === 0" class="mt-1 text-xs text-zinc-600">
          Nenhuma conta cadastrada.
          <RouterLink to="/contas" class="font-bold underline underline-offset-2">
            Criar conta
          </RouterLink>
        </p>
      </div>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <UiField
        id="lancamento-vencimento"
        label="Data de vencimento"
        :erro="erroDe('dataVencimento')"
        erro-id="erro-vencimento"
      >
        <UiInput
          id="lancamento-vencimento"
          v-model="dataVencimento"
          type="date"
          required
          :erro="erroDe('dataVencimento')"
          erro-id="erro-vencimento"
        />
      </UiField>

      <UiField
        id="lancamento-data"
        label="Data do lançamento"
        :erro="erroDe('data')"
        erro-id="erro-data"
      >
        <UiInput
          id="lancamento-data"
          v-model="data"
          type="date"
          required
          :erro="erroDe('data')"
          erro-id="erro-data"
        />
      </UiField>
    </div>

    <div
      v-if="props.modo === 'novo'"
      class="rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-3"
    >
      <UiSwitch
        id="lancamento-ja-pago"
        v-model="jaPago"
        :label="rotuloJaPago"
      />
      <p class="mt-1 text-[11px] font-medium text-zinc-600">
        {{ dicaJaPago }}
      </p>
    </div>

    <div v-if="props.modo === 'novo'" class="space-y-3 rounded-xl border-2 border-zinc-200 bg-zinc-50 p-3">
      <UiField id="lancamento-repeticao" label="Repetição">
        <UiRadioGroup
          :model-value="repeticao"
          :opcoes="opcoesRepeticao"
          variante="pills"
          :colunas="3"
          aria-label="Repetição do lançamento"
          @update:model-value="(v) => (repeticao = v as 'unico' | 'recorrente' | 'parcelado')"
        />
      </UiField>

      <div
        v-if="repeticao !== 'unico'"
        class="grid gap-3"
        :class="repeticao === 'parcelado' ? 'sm:grid-cols-[8.5rem_1fr]' : 'max-w-[11rem]'"
      >
        <UiField
          id="lancamento-qtd-repeticoes"
          :label="repeticao === 'recorrente' ? 'Repetir por (meses)' : 'Qtd. parcelas'"
          :erro="erroDe('quantidadeRepeticoes')"
          erro-id="erro-qtd-repeticoes"
        >
          <UiInput
            id="lancamento-qtd-repeticoes"
            v-model="quantidadeRepeticoesTexto"
            type="number"
            min="2"
            max="120"
            mono
            required
            :erro="erroDe('quantidadeRepeticoes')"
            erro-id="erro-qtd-repeticoes"
          />
        </UiField>

        <UiField
          v-if="repeticao === 'parcelado'"
          id="lancamento-modo-parcelado"
          label="Valor informado é"
        >
          <UiRadioGroup
            :model-value="modoValorParcelado"
            :opcoes="opcoesModoParcelado"
            variante="pills"
            :colunas="2"
            aria-label="Modo de cálculo das parcelas"
            @update:model-value="(v) => (modoValorParcelado = v as 'total' | 'parcela')"
          />
        </UiField>
      </div>

      <p
        v-if="resumoParcelamento"
        class="font-mono-num text-xs font-bold text-zinc-700"
      >
        {{ resumoParcelamento }}
      </p>
    </div>

    <div
      v-else-if="props.item?.serieId"
      class="space-y-2 rounded-xl border-2 border-zinc-200 bg-zinc-50 p-3"
    >
      <UiField id="lancamento-escopo-serie" label="Aplicar alterações em">
        <UiRadioGroup
          :model-value="escopo"
          :opcoes="opcoesEscopoSerie"
          variante="pills"
          :colunas="2"
          aria-label="Escopo da alteração na série"
          @update:model-value="(v) => (escopo = v as EscopoSerieLancamento)"
        />
      </UiField>
      <p class="text-[11px] font-medium text-zinc-600">
        Lançamentos já pagos nunca são alterados.
      </p>
    </div>

    <!-- Erro geral (400 sem campo / 409 / 5xx) — inline, nunca só toast (SPEC-UI §7) -->
    <p
      v-if="mostrarErroGeral"
      class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
      role="alert"
    >
      {{ mostrarErroGeral }}
    </p>

    <div v-if="!props.ocultarAcoes" class="flex flex-wrap justify-end gap-3 pt-1">
      <UiButton variante="light" tipo="button" @click="aoCancelar">Cancelar</UiButton>
      <UiButton variante="dark" tipo="submit" :carregando="props.salvando">
        {{ props.modo === "novo" ? "Salvar lançamento" : "Salvar alterações" }}
      </UiButton>
    </div>
  </form>
</template>
