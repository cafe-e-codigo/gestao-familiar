<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ErroApi } from "@/api/http";
import type { EntradaCartao, ItemCartao } from "@/api/modules/cartoes";
import type { ItemConta } from "@/api/modules/contas";
import UiButton from "@/components/ui/UiButton.vue";
import UiField from "@/components/ui/UiField.vue";
import UiInput from "@/components/ui/UiInput.vue";
import UiMoneyInput from "@/components/ui/UiMoneyInput.vue";
import UiSelect from "@/components/ui/UiSelect.vue";

const props = withDefaults(
  defineProps<{
    modo: "novo" | "editar";
    cartao?: ItemCartao | null;
    contas: ItemConta[];
    falha?: ErroApi | null;
    salvando?: boolean;
    formId?: string;
    ocultarAcoes?: boolean;
  }>(),
  { cartao: null, falha: null, salvando: false, formId: undefined, ocultarAcoes: false },
);

const emit = defineEmits<{ salvar: [entrada: EntradaCartao]; cancelar: [] }>();

const BANDEIRAS: Array<{ valor: string; rotulo: string }> = [
  { valor: "mastercard", rotulo: "Mastercard" },
  { valor: "visa", rotulo: "Visa" },
  { valor: "elo", rotulo: "Elo" },
  { valor: "amex", rotulo: "American Express" },
  { valor: "hipercard", rotulo: "Hipercard" },
  { valor: "loja", rotulo: "Cartão de loja / Private Label" },
  { valor: "outro", rotulo: "Outro" },
  { valor: "__personalizada__", rotulo: "Outra bandeira (digitar)…" },
];
const PRESETS_BANDEIRA = new Set(
  BANDEIRAS.map((b) => b.valor).filter((v) => v !== "__personalizada__"),
);

function resolverBandeiraInicial(valor?: string | null): { preset: string; personalizada: string } {
  if (!valor) return { preset: "mastercard", personalizada: "" };
  if (PRESETS_BANDEIRA.has(valor)) return { preset: valor, personalizada: "" };
  return { preset: "__personalizada__", personalizada: valor };
}

const inicialBandeira = resolverBandeiraInicial(props.cartao?.bandeira);
const nome = ref(props.cartao?.nome ?? "");
const bandeira = ref<string>(inicialBandeira.preset);
const bandeiraPersonalizada = ref(inicialBandeira.personalizada);
const ultimosDigitos = ref(props.cartao?.ultimosDigitos ?? "");
const limiteCents = ref<number | null>(props.cartao ? props.cartao.limiteCents : null);
const diaFechamento = ref(props.cartao?.diaFechamento ?? 5);
const contaPagamentoId = ref<number | null>(
  props.cartao?.contaPagamentoId ?? props.contas[0]?.id ?? null,
);
const erros = ref<Record<string, string>>({});

watch(
  () => props.cartao,
  (c) => {
    const b = resolverBandeiraInicial(c?.bandeira);
    nome.value = c?.nome ?? "";
    bandeira.value = b.preset;
    bandeiraPersonalizada.value = b.personalizada;
    ultimosDigitos.value = c?.ultimosDigitos ?? "";
    limiteCents.value = c ? c.limiteCents : null;
    diaFechamento.value = c?.diaFechamento ?? 5;
    contaPagamentoId.value = c?.contaPagamentoId ?? props.contas[0]?.id ?? null;
    erros.value = {};
  },
);

const opcoesBandeira = BANDEIRAS.map((b) => ({ valor: b.valor, rotulo: b.rotulo }));
const opcoesContas = computed(() =>
  props.contas.map((c) => ({ valor: c.id, rotulo: c.nome })),
);

function erroDe(campo: string): string | undefined {
  const srv = props.falha?.errosCampo.find((e) => e.field === campo)?.message;
  return srv ?? erros.value[campo];
}

function submeter() {
  const encontrados: Record<string, string> = {};
  if (!nome.value.trim()) encontrados.nome = "Informe o nome do cartão.";
  const bandeiraFinal =
    bandeira.value === "__personalizada__" ? bandeiraPersonalizada.value.trim() : bandeira.value;
  if (!bandeiraFinal) {
    encontrados.bandeira = "Informe o nome da bandeira ou emissor.";
  }
  if (!/^\d{4}$/.test(ultimosDigitos.value.trim())) {
    encontrados.ultimosDigitos = "Informe exatamente os 4 últimos dígitos.";
  }
  const limite = limiteCents.value;
  if (limite === null || limite <= 0) {
    encontrados.limiteCents = "Informe um limite maior que zero.";
  }
  if (diaFechamento.value < 1 || diaFechamento.value > 31) {
    encontrados.diaFechamento = "Dia entre 1 e 31.";
  }
  if (!contaPagamentoId.value) encontrados.contaPagamentoId = "Selecione a conta de pagamento.";

  erros.value = encontrados;
  if (Object.keys(encontrados).length > 0 || limite === null || limite <= 0 || !contaPagamentoId.value) {
    return;
  }

  emit("salvar", {
    nome: nome.value.trim(),
    bandeira: bandeiraFinal,
    ultimosDigitos: ultimosDigitos.value.trim(),
    limiteCents: limite,
    diaFechamento: Number(diaFechamento.value),
    contaPagamentoId: contaPagamentoId.value,
  });
}
</script>

<template>
  <form :id="props.formId" novalidate class="space-y-4" @submit.prevent="submeter">
    <UiField
      id="cartao-nome"
      label="Nome do cartão"
      :erro="erroDe('nome')"
      erro-id="erro-cartao-nome"
    >
      <UiInput
        id="cartao-nome"
        v-model="nome"
        type="text"
        placeholder="Ex.: Nubank Ultravioleta"
        :erro="erroDe('nome')"
        erro-id="erro-cartao-nome"
      />
    </UiField>

    <div class="grid gap-4 sm:grid-cols-2">
      <UiField id="cartao-bandeira" label="Bandeira">
        <UiSelect
          id="cartao-bandeira"
          :model-value="bandeira"
          :opcoes="opcoesBandeira"
          @update:model-value="(v) => (bandeira = String(v))"
        />
      </UiField>

      <UiField
        id="cartao-digitos"
        label="Últimos 4 dígitos"
        :erro="erroDe('ultimosDigitos')"
        erro-id="erro-cartao-digitos"
      >
        <UiInput
          id="cartao-digitos"
          v-model="ultimosDigitos"
          type="text"
          inputmode="numeric"
          :maxlength="4"
          placeholder="4821"
          mono
          :erro="erroDe('ultimosDigitos')"
          erro-id="erro-cartao-digitos"
        />
      </UiField>
    </div>

    <UiField
      v-if="bandeira === '__personalizada__'"
      id="cartao-bandeira-custom"
      label="Nome da bandeira ou emissor"
      :erro="erroDe('bandeira')"
      erro-id="erro-cartao-bandeira-custom"
    >
      <UiInput
        id="cartao-bandeira-custom"
        v-model="bandeiraPersonalizada"
        type="text"
        :maxlength="40"
        placeholder="Ex.: Tenda Atacado, VoxCred, Credsystem"
        :erro="erroDe('bandeira')"
        erro-id="erro-cartao-bandeira-custom"
      />
    </UiField>

    <UiField
      id="cartao-limite"
      label="Limite total"
      :erro="erroDe('limiteCents')"
      erro-id="erro-cartao-limite"
    >
      <UiMoneyInput
        id="cartao-limite"
        v-model="limiteCents"
        placeholder="5.000,00"
        required
        :erro="erroDe('limiteCents')"
        erro-id="erro-cartao-limite"
      />
    </UiField>

    <UiField
      id="cartao-fechamento"
      label="Dia de fechamento da fatura"
      hint="O vencimento exato é lido automaticamente em cada fatura importada."
      :erro="erroDe('diaFechamento')"
      erro-id="erro-cartao-fechamento"
    >
      <UiInput
        id="cartao-fechamento"
        :model-value="diaFechamento"
        type="number"
        :min="1"
        :max="31"
        :erro="erroDe('diaFechamento')"
        erro-id="erro-cartao-fechamento"
        @update:model-value="(v) => (diaFechamento = Number(v))"
      />
    </UiField>

    <UiField
      id="cartao-conta"
      label="Conta de pagamento da fatura"
      :erro="erroDe('contaPagamentoId')"
      erro-id="erro-cartao-conta"
    >
      <UiSelect
        id="cartao-conta"
        :model-value="contaPagamentoId"
        :opcoes="opcoesContas"
        searchable
        :erro="erroDe('contaPagamentoId')"
        erro-id="erro-cartao-conta"
        @update:model-value="(v) => (contaPagamentoId = Number(v))"
      />
    </UiField>

    <p
      v-if="falha && falha.errosCampo.length === 0"
      class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
      role="alert"
    >
      {{ falha.detail ?? "Não foi possível salvar o cartão." }}
    </p>

    <div v-if="!props.ocultarAcoes" class="flex flex-wrap justify-end gap-3 pt-1">
      <UiButton variante="light" @click="emit('cancelar')">Cancelar</UiButton>
      <UiButton variante="dark" tipo="submit" :carregando="salvando">
        {{ modo === "editar" ? "Salvar alterações" : "Criar cartão" }}
      </UiButton>
    </div>
  </form>
</template>
