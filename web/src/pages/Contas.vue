<script setup lang="ts">
import { computed, ref } from "vue";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import type { EntradaConta, ItemConta } from "@/api/modules/contas";
import { useContas } from "@/composables/useContas";
import {
  calcularSaldoAtualParaSaldoInicial,
  calcularSaldoInicialParaSaldoAtual,
} from "@/composables/useSaldoConta";
import { useToastStore } from "@/stores/toast";
import ContaCard from "@/components/domain/ContaCard.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import ModalDialog from "@/components/ui/ModalDialog.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import SectionTitle from "@/components/ui/SectionTitle.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiField from "@/components/ui/UiField.vue";
import UiInput from "@/components/ui/UiInput.vue";
import UiMoneyInput from "@/components/ui/UiMoneyInput.vue";
import UiRadioGroup from "@/components/ui/UiRadioGroup.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import UiSkeleton from "@/components/ui/UiSkeleton.vue";
import UiSwitch from "@/components/ui/UiSwitch.vue";

/**
 * SPEC-UI §4.2-6 — /contas (imune a `?m=`, SPEC-TECH §5.5):
 *  - saldo total = soma de CENTAVOS INTEIROS do `GET /contas`
 *    (`saldoDisponivelCents` + `saldoProjetadoCents`) — nunca soma de lançamentos;
 *  - CRUD completo com edição de saldo inicial (direta ou via novo saldo atual desejado);
 *  - erro de exclusão (conta com lançamentos) vira painel inline com `detail`.
 */
const { itens, carregando, erro, carregar, criar, editar, excluir, totalDisponivel, totalProjetado } =
  useContas();

const toast = useToastStore();

/** Enum de `tipo` derivado do contrato — literais do DDL (SPEC-TECH Seção III). */
type TipoConta = EntradaConta["tipo"];
const TIPOS: TipoConta[] = ["corrente", "poupanca", "cartao", "dinheiro"];
const ROTULOS: Record<string, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  cartao: "Cartão",
  dinheiro: "Dinheiro físico",
};
const TONS: Array<"coral" | "lilac" | "mint"> = ["coral", "lilac", "mint"];
const opcoesTipo = TIPOS.map((valor) => ({ valor, rotulo: ROTULOS[valor] ?? valor }));

/* ---------- modal de criação/edição ---------- */
type ModoSaldo = "inicial" | "atual";
const opcoesModoSaldo = [
  { valor: "inicial", rotulo: "Editar saldo inicial", tom: "amber" as const },
  { valor: "atual", rotulo: "Definir novo saldo atual", tom: "mint" as const },
];

const modo = ref<"novo" | "editar" | null>(null);
const contaEditando = ref<ItemConta | null>(null);
const nome = ref("");
const tipo = ref<TipoConta>("corrente");
const principal = ref(false);
const modoSaldo = ref<ModoSaldo>("inicial");
const saldoInicialCents = ref<number | null>(null);
const saldoAtualDesejadoCents = ref<number | null>(null);
const errosCampo = ref<Record<string, string>>({});
const falhaForm = ref<ErroApi | null>(null);
const salvando = ref(false);

const confirmandoExclusao = ref<ItemConta | null>(null);
const excluindo = ref(false);
const falhaExclusao = ref<ErroApi | null>(null);

const saldoInicialCalculado = computed<number | null>(() => {
  const conta = contaEditando.value;
  if (!conta || modo.value !== "editar") return null;
  if (saldoAtualDesejadoCents.value === null) return null;
  return calcularSaldoInicialParaSaldoAtual(
    conta.saldoInicialCents,
    conta.saldoDisponivelCents,
    saldoAtualDesejadoCents.value,
  );
});

const saldoAtualProjetadoEdicao = computed<number | null>(() => {
  const conta = contaEditando.value;
  if (!conta || modo.value !== "editar") return null;
  if (saldoInicialCents.value === null) return null;
  return calcularSaldoAtualParaSaldoInicial(
    conta.saldoInicialCents,
    conta.saldoDisponivelCents,
    saldoInicialCents.value,
  );
});

function trocarModoSaldo(novoModo: string | number) {
  if (novoModo !== "inicial" && novoModo !== "atual") return;
  if (novoModo === modoSaldo.value) return;

  const conta = contaEditando.value;
  if (conta) {
    if (novoModo === "atual" && saldoAtualProjetadoEdicao.value !== null) {
      saldoAtualDesejadoCents.value = saldoAtualProjetadoEdicao.value;
    } else if (novoModo === "inicial" && saldoInicialCalculado.value !== null) {
      saldoInicialCents.value = saldoInicialCalculado.value;
    }
  }

  modoSaldo.value = novoModo;
  if (errosCampo.value.saldoInicialCents) {
    const { saldoInicialCents: _, ...restante } = errosCampo.value;
    errosCampo.value = restante;
  }
}

function abrirNovo() {
  modo.value = "novo";
  contaEditando.value = null;
  nome.value = "";
  tipo.value = "corrente";
  principal.value = false;
  modoSaldo.value = "inicial";
  saldoInicialCents.value = null;
  saldoAtualDesejadoCents.value = null;
  errosCampo.value = {};
  falhaForm.value = null;
  falhaExclusao.value = null;
}

function abrirEdicao(conta: ItemConta) {
  modo.value = "editar";
  contaEditando.value = conta;
  nome.value = conta.nome;
  tipo.value = conta.tipo;
  principal.value = conta.principal;
  modoSaldo.value = "inicial";
  saldoInicialCents.value = conta.saldoInicialCents;
  saldoAtualDesejadoCents.value = conta.saldoDisponivelCents;
  errosCampo.value = {};
  falhaForm.value = null;
  falhaExclusao.value = null;
}

function fecharModal() {
  modo.value = null;
  contaEditando.value = null;
  falhaForm.value = null;
  errosCampo.value = {};
}

async function salvar() {
  if (salvando.value) return;
  errosCampo.value = {};
  falhaForm.value = null;

  if (!nome.value.trim()) {
    errosCampo.value = { nome: "Informe o nome da conta." };
    return;
  }

  let saldoFinalCents = 0;
  if (modo.value === "novo") {
    saldoFinalCents = saldoInicialCents.value ?? 0;
  } else if (contaEditando.value) {
    if (modoSaldo.value === "inicial") {
      if (saldoInicialCents.value === null) {
        errosCampo.value = { saldoInicialCents: "Informe um saldo inicial válido (ex.: 1.200,00 ou -500,00)." };
        return;
      }
      saldoFinalCents = saldoInicialCents.value;
    } else {
      if (saldoAtualDesejadoCents.value === null) {
        errosCampo.value = { saldoInicialCents: "Informe um saldo atual válido (ex.: 1.200,00 ou -500,00)." };
        return;
      }
      saldoFinalCents = calcularSaldoInicialParaSaldoAtual(
        contaEditando.value.saldoInicialCents,
        contaEditando.value.saldoDisponivelCents,
        saldoAtualDesejadoCents.value,
      );
    }
  }

  const base: EntradaConta = {
    nome: nome.value.trim(),
    tipo: tipo.value,
    saldoInicialCents: saldoFinalCents,
    principal: principal.value,
  };

  salvando.value = true;
  try {
    if (modo.value === "novo") {
      await criar(base);
      toast.mostrar("Conta criada.", "sucesso");
    } else if (contaEditando.value) {
      await editar(contaEditando.value.id, base);
      toast.mostrar("Conta atualizada.", "sucesso");
    }
    fecharModal();
  } catch (falha) {
    const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    falhaForm.value = erroApi;
    if (erroApi.ehValidacao) {
      const mapa: Record<string, string> = {};
      for (const campo of erroApi.errosCampo) mapa[campo.field] = campo.message;
      errosCampo.value = mapa;
    }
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
    const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    confirmandoExclusao.value = null;
    falhaExclusao.value = erroApi;
    if (!erroApi.ehValidacao && erroApi.status !== 409 && erroApi.status !== 422) {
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

const mensagemFalhaExclusao = computed(() => {
  const falha = falhaExclusao.value;
  if (!falha) return "";
  if (falha.ehRede || falha.status >= 500)
    return "Falha do servidor. Tente novamente em instantes.";
  return falha.detail ?? "Não foi possível excluir a conta.";
});
</script>

<template>
  <div class="space-y-6">
    <!-- Saldo total (soma de centavos do GET /contas) -->
    <div
      class="nb-panel grain flex flex-wrap items-end justify-between gap-6 rounded-2xl bg-white p-5 sm:p-6"
    >
      <div>
        <p class="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
          Saldo total disponível (só pago)
        </p>
        <p class="mt-2 font-mono-num text-[clamp(1.5rem,3vw,2.1rem)] font-bold">
          <MoneyValue :centavos="totalDisponivel" />
        </p>
      </div>
      <div>
        <p class="text-[10px] font-bold uppercase tracking-[.18em] text-zinc-600">
          Projetado (pago + pendente)
        </p>
        <p class="mt-2 font-mono-num text-xl font-bold">
          <MoneyValue :centavos="totalProjetado" />
        </p>
      </div>
      <UiButton variante="dark" @click="abrirNovo">
        <component :is="icones.adicionar" class="h-4 w-4" aria-hidden="true" />
        Nova conta
      </UiButton>
    </div>

    <!-- Erro de exclusão / regra de domínio — painel inline (§7) -->
    <div
      v-if="falhaExclusao && confirmandoExclusao === null"
      class="nb-panel rounded-xl bg-rose-50 px-4 py-3"
      role="alert"
    >
      <p class="text-sm font-bold text-rose-950">{{ mensagemFalhaExclusao }}</p>
      <button
        type="button"
        class="mt-1 rounded-md text-xs font-bold underline underline-offset-4"
        @click="falhaExclusao = null"
      >
        Dispensar aviso
      </button>
    </div>

    <section aria-labelledby="titulo-contas">
      <SectionTitle id="titulo-contas" eyebrow="Suas contas" titulo="Saldo por conta" />

      <div v-if="carregando && itens.length === 0" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div v-for="n in 3" :key="n" class="nb-panel rounded-2xl bg-white p-5" aria-hidden="true">
          <div class="skeleton mb-5 h-6 w-36" />
          <div class="skeleton h-7 w-40" />
          <div class="skeleton mt-4 h-4 w-32" />
        </div>
        <span class="sr-only" role="status">Carregando contas…</span>
      </div>

      <ErroEstado
        v-else-if="erro && itens.length === 0"
        :falha="erro"
        titulo="Não foi possível carregar as contas"
        @tentar="carregar"
      />

      <EmptyState
        v-else-if="itens.length === 0"
        titulo="Nenhuma conta cadastrada."
        descricao="Crie a primeira conta para começar a registrar lançamentos."
        :icone="icones.contas"
      >
        <div class="mt-4">
          <UiButton variante="dark" @click="abrirNovo">Nova conta</UiButton>
        </div>
      </EmptyState>

      <div v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <ContaCard
          v-for="(conta, indice) in itens"
          :key="conta.id"
          :conta="conta"
          :tom="TONS[indice % TONS.length]"
          @editar="abrirEdicao(conta)"
          @excluir="confirmandoExclusao = conta"
        />
      </div>
    </section>

    <!-- Modal de conta -->
    <ModalDialog
      :aberto="modo !== null"
      :titulo="modo === 'editar' ? 'Editar conta' : 'Nova conta'"
      eyebrow="Ação rápida"
      @fechar="fecharModal"
    >
      <form id="form-conta" novalidate class="space-y-4" @submit.prevent="salvar">
        <UiField id="conta-nome" label="Nome" :erro="errosCampo.nome" erro-id="erro-nome-conta">
          <UiInput
            id="conta-nome"
            v-model="nome"
            type="text"
            autocomplete="off"
            required
            :erro="errosCampo.nome"
            erro-id="erro-nome-conta"
          />
        </UiField>

        <UiField id="conta-tipo" label="Tipo" :erro="errosCampo.tipo" erro-id="erro-tipo-conta">
          <UiSelect
            id="conta-tipo"
            :model-value="tipo"
            :opcoes="opcoesTipo"
            :erro="errosCampo.tipo"
            erro-id="erro-tipo-conta"
            @update:model-value="(v) => (tipo = v as TipoConta)"
          />
        </UiField>

        <div class="rounded-xl border-2 border-zinc-900 bg-[#faf7f0] px-3.5 py-2.5">
          <UiSwitch
            id="conta-principal"
            v-model="principal"
            label="Conta principal (padrão na Visão Geral)"
          />
        </div>

        <UiField
          v-if="modo === 'novo'"
          id="conta-saldo-inicial"
          label="Saldo inicial"
          opcional
          :erro="errosCampo.saldoInicialCents"
          erro-id="erro-saldo-inicial"
        >
          <UiMoneyInput
            id="conta-saldo-inicial"
            v-model="saldoInicialCents"
            permitir-negativo
            :erro="errosCampo.saldoInicialCents"
            erro-id="erro-saldo-inicial"
          />
        </UiField>

        <div
          v-else-if="modo === 'editar' && contaEditando"
          class="space-y-3 rounded-xl border-2 border-[#1f1f23] bg-[#faf7f0] p-3.5"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p class="text-[10px] font-bold uppercase tracking-[.14em] text-zinc-600">
                Saldo atual (disponível)
              </p>
              <p class="mt-0.5 font-mono-num text-lg font-bold">
                <MoneyValue :centavos="contaEditando.saldoDisponivelCents" />
              </p>
            </div>
            <div class="text-right">
              <p class="text-[10px] font-bold uppercase tracking-[.14em] text-zinc-600">
                Saldo inicial atual
              </p>
              <p class="mt-0.5 font-mono-num text-sm font-bold">
                <MoneyValue :centavos="contaEditando.saldoInicialCents" />
              </p>
            </div>
          </div>

          <UiRadioGroup
            :model-value="modoSaldo"
            :opcoes="opcoesModoSaldo"
            variante="pills"
            :colunas="2"
            aria-label="Como ajustar o saldo da conta"
            @update:model-value="trocarModoSaldo"
          />

          <UiField
            v-if="modoSaldo === 'inicial'"
            id="conta-saldo-inicial-edicao"
            label="Saldo inicial"
            hint="Aceita zero ou valores negativos (ex.: -500,00)."
            :erro="errosCampo.saldoInicialCents"
            erro-id="erro-saldo-inicial"
          >
            <UiMoneyInput
              id="conta-saldo-inicial-edicao"
              v-model="saldoInicialCents"
              permitir-negativo
              :erro="errosCampo.saldoInicialCents"
              erro-id="erro-saldo-inicial"
            />
          </UiField>

          <UiField
            v-else
            id="conta-saldo-atual-desejado"
            label="Novo saldo atual (disponível)"
            hint="O saldo inicial será ajustado para atingir esse valor sem mexer nos lançamentos passados."
            :erro="errosCampo.saldoInicialCents"
            erro-id="erro-saldo-inicial"
          >
            <UiMoneyInput
              id="conta-saldo-atual-desejado"
              v-model="saldoAtualDesejadoCents"
              permitir-negativo
              :erro="errosCampo.saldoInicialCents"
              erro-id="erro-saldo-inicial"
            />
          </UiField>

          <p
            v-if="modoSaldo === 'inicial' && saldoAtualProjetadoEdicao !== null"
            class="text-xs font-medium text-zinc-700"
          >
            Saldo atual resultante:
            <strong class="font-mono-num">
              <MoneyValue :centavos="saldoAtualProjetadoEdicao" />
            </strong>
          </p>
          <p
            v-else-if="modoSaldo === 'atual' && saldoInicialCalculado !== null"
            class="text-xs font-medium text-zinc-700"
          >
            Novo saldo inicial calculado:
            <strong class="font-mono-num">
              <MoneyValue :centavos="saldoInicialCalculado" />
            </strong>
          </p>
        </div>

        <p
          v-if="falhaForm && Object.keys(errosCampo).length === 0"
          class="rounded-xl border-2 border-rose-500 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900"
          role="alert"
        >
          {{
            falhaForm.ehRede || falhaForm.status >= 500
              ? "Falha do servidor. Tente novamente em instantes."
              : (falhaForm.detail ?? "Não foi possível salvar.")
          }}
        </p>

      </form>

      <template #footer>
        <div class="flex flex-wrap justify-end gap-3">
          <UiButton variante="light" @click="fecharModal">Cancelar</UiButton>
          <UiButton variante="dark" tipo="submit" form="form-conta" :carregando="salvando">
            {{ modo === "editar" ? "Salvar alterações" : "Criar conta" }}
          </UiButton>
        </div>
      </template>
    </ModalDialog>

    <!-- Confirmação de exclusão -->
    <ModalDialog
      :aberto="confirmandoExclusao !== null"
      titulo="Excluir conta?"
      eyebrow="Confirmar"
      @fechar="confirmandoExclusao = null"
    >
      <p class="text-sm text-zinc-700">
        A conta <strong>{{ confirmandoExclusao?.nome }}</strong> será removida. Contas que possuem
        lançamentos vinculados não podem ser excluídas antes da remoção desses lançamentos.
      </p>
      <template #footer>
        <div class="flex flex-wrap justify-end gap-3">
          <UiButton variante="light" @click="confirmandoExclusao = null">Cancelar</UiButton>
          <UiButton variante="dark" :carregando="excluindo" @click="confirmarExclusao">
            Excluir conta
          </UiButton>
        </div>
      </template>
    </ModalDialog>
  </div>
</template>
