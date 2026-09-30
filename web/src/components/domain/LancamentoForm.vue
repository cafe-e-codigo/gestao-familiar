<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { ErroApi } from "@/api/http";
import type { EntradaLancamento, ItemLancamento } from "@/api/modules/lancamentos";
import type { ItemCategoria } from "@/api/modules/categorias";
import type { ItemConta } from "@/api/modules/contas";
import { useDate } from "@/composables/useDate";
import { useMoney } from "@/composables/useMoney";
import UiButton from "@/components/ui/UiButton.vue";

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
  }>(),
  { item: null, falha: null, salvando: false },
);

const emit = defineEmits<{ salvar: [entrada: EntradaLancamento]; cancelar: [] }>();

const { paraCentavos } = useMoney();
const { hojeCalendario } = useDate();

const tipo = ref<"entrada" | "saida">(props.item?.tipo === "entrada" ? "entrada" : "saida");
const descricao = ref(props.item?.descricao ?? "");
const valorTexto = ref(
  props.item
    ? new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2 }).format(
        props.item.valorCents / 100,
      )
    : "",
);
const categoriaId = ref<number | null>(props.item?.categoria?.id ?? null);
const contaId = ref<number | null>(props.item?.conta?.id ?? null);
const data = ref(props.item?.data ?? hojeCalendario());

const erros = ref<Record<string, string>>({});
const descricaoRef = ref<HTMLInputElement | null>(null);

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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.value))
    encontrados.data = "Informe a data no formato dia/mês/ano.";
  if (paraCentavos(valorTexto.value) === null)
    encontrados.valorCents = "Informe um valor maior que zero (ex.: 486,32).";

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
  const centavos = paraCentavos(valorTexto.value);
  if (conta === null || categoria === null || centavos === null) return;

  // shape literal de `CriarLancamento` (contracts) — transferência nasce no P1
  const entrada: EntradaLancamento = {
    tipo: tipo.value,
    descricao: descricao.value.trim(),
    valorCents: centavos,
    data: data.value,
    contaId: conta,
    categoriaId: categoria,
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
  <form novalidate class="space-y-4" @submit.prevent="submeter">
    <!-- Tipo primeiro (SPEC-PROD §4: tipo antes de valor/descrição) -->
    <div class="grid grid-cols-2 gap-2" role="group" aria-label="Tipo do lançamento">
      <button
        type="button"
        class="rounded-xl border-2 px-3 py-3 text-sm font-bold transition"
        :class="
          tipo === 'saida'
            ? 'border-zinc-950 bg-rose-200 shadow-[2px_2px_0_#18181b]'
            : 'border-zinc-300 bg-white'
        "
        :aria-pressed="tipo === 'saida'"
        @click="tipo = 'saida'"
      >
        − Saída
      </button>
      <button
        type="button"
        class="rounded-xl border-2 px-3 py-3 text-sm font-bold transition"
        :class="
          tipo === 'entrada'
            ? 'border-zinc-950 bg-emerald-200 shadow-[2px_2px_0_#18181b]'
            : 'border-zinc-300 bg-white'
        "
        :aria-pressed="tipo === 'entrada'"
        @click="tipo = 'entrada'"
      >
        + Entrada
      </button>
    </div>

    <div>
      <label for="lancamento-descricao" class="mb-1 block text-xs font-bold">Descrição</label>
      <input
        id="lancamento-descricao"
        ref="descricaoRef"
        v-model="descricao"
        type="text"
        maxlength="120"
        autocomplete="off"
        required
        class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
        :class="erroDe('descricao') ? 'border-rose-500' : 'border-zinc-950'"
        :aria-invalid="erroDe('descricao') ? 'true' : undefined"
        :aria-describedby="erroDe('descricao') ? 'erro-descricao' : undefined"
        aria-errormessage="erro-descricao"
      />
      <p v-if="erroDe('descricao')" id="erro-descricao" class="mt-1 text-xs font-bold text-rose-700">
        {{ erroDe("descricao") }}
      </p>
    </div>

    <div>
      <label for="lancamento-valor" class="mb-1 block text-xs font-bold">Valor</label>
      <div class="relative">
        <span
          class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-bold text-zinc-600"
          aria-hidden="true"
        >
          R$
        </span>
        <input
          id="lancamento-valor"
          v-model="valorTexto"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          required
          placeholder="0,00"
          class="w-full rounded-xl border-2 bg-white py-2.5 pl-10 pr-3 font-mono-num text-sm"
          :class="erroDe('valorCents') ? 'border-rose-500' : 'border-zinc-950'"
          :aria-invalid="erroDe('valorCents') ? 'true' : undefined"
          :aria-describedby="erroDe('valorCents') ? 'erro-valor' : undefined"
          aria-errormessage="erro-valor"
        />
      </div>
      <p v-if="erroDe('valorCents')" id="erro-valor" class="mt-1 text-xs font-bold text-rose-700">
        {{ erroDe("valorCents") }}
      </p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label for="lancamento-categoria" class="mb-1 block text-xs font-bold">Categoria</label>
        <select
          id="lancamento-categoria"
          v-model="categoriaId"
          required
          class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
          :class="erroDe('categoriaId') ? 'border-rose-500' : 'border-zinc-950'"
          :aria-invalid="erroDe('categoriaId') ? 'true' : undefined"
          :aria-describedby="erroDe('categoriaId') ? 'erro-categoria' : undefined"
        >
          <option :value="null" disabled>Selecione…</option>
          <option v-for="categoria in props.categorias" :key="categoria.id" :value="categoria.id">
            {{ categoria.nome }}
          </option>
        </select>
        <p
          v-if="erroDe('categoriaId')"
          id="erro-categoria"
          class="mt-1 text-xs font-bold text-rose-700"
        >
          {{ erroDe("categoriaId") }}
        </p>
      </div>

      <div>
        <label for="lancamento-conta" class="mb-1 block text-xs font-bold">Conta</label>
        <select
          id="lancamento-conta"
          v-model="contaId"
          required
          class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
          :class="erroDe('contaId') ? 'border-rose-500' : 'border-zinc-950'"
          :aria-invalid="erroDe('contaId') ? 'true' : undefined"
          :aria-describedby="erroDe('contaId') ? 'erro-conta' : undefined"
        >
          <option :value="null" disabled>Selecione…</option>
          <option v-for="conta in props.contas" :key="conta.id" :value="conta.id">
            {{ conta.nome }}
          </option>
        </select>
        <p v-if="erroDe('contaId')" id="erro-conta" class="mt-1 text-xs font-bold text-rose-700">
          {{ erroDe("contaId") }}
        </p>
      </div>
    </div>

    <div>
      <label for="lancamento-data" class="mb-1 block text-xs font-bold">Data</label>
      <input
        id="lancamento-data"
        v-model="data"
        type="date"
        required
        class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
        :class="erroDe('data') ? 'border-rose-500' : 'border-zinc-950'"
        :aria-invalid="erroDe('data') ? 'true' : undefined"
        :aria-describedby="erroDe('data') ? 'erro-data' : undefined"
        aria-errormessage="erro-data"
      />
      <p v-if="erroDe('data')" id="erro-data" class="mt-1 text-xs font-bold text-rose-700">
        {{ erroDe("data") }}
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

    <div class="flex flex-wrap justify-end gap-3 pt-1">
      <UiButton variante="light" tipo="button" @click="aoCancelar">Cancelar</UiButton>
      <UiButton variante="dark" tipo="submit" :carregando="props.salvando">
        {{ props.modo === "novo" ? "Salvar lançamento" : "Salvar alterações" }}
      </UiButton>
    </div>
  </form>
</template>
