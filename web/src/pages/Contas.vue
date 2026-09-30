<script setup lang="ts">
import { computed, ref } from "vue";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import type { EntradaConta, ItemConta } from "@/api/modules/contas";
import { useContas } from "@/composables/useContas";
import { useMoney } from "@/composables/useMoney";
import { useToastStore } from "@/stores/toast";
import ContaCard from "@/components/domain/ContaCard.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import ModalDialog from "@/components/ui/ModalDialog.vue";
import MoneyValue from "@/components/ui/MoneyValue.vue";
import SectionTitle from "@/components/ui/SectionTitle.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiSkeleton from "@/components/ui/UiSkeleton.vue";

/**
 * SPEC-UI §4.2-6 — /contas (imune a `?m=`, SPEC-TECH §5.5):
 *  - saldo total = soma de CENTAVOS INTEIROS do `GET /contas`
 *    (`saldoDisponivelCents` + `saldoProjetadoCents`) — nunca soma de lançamentos;
 *  - CRUD completo; saldo inicial digitado SÓ na criação (SPEC-PROD §3-P0-1);
 *  - erro de exclusão (conta com lançamentos) vira painel inline com `detail`.
 */
const { itens, carregando, erro, carregar, criar, editar, excluir, totalDisponivel, totalProjetado } =
  useContas();

const { paraCentavos } = useMoney();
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

/* ---------- modal de criação/edição ---------- */
const modo = ref<"novo" | "editar" | null>(null);
const contaEditando = ref<ItemConta | null>(null);
const nome = ref("");
const tipo = ref<TipoConta>("corrente");
const saldoInicial = ref("");
const errosCampo = ref<Record<string, string>>({});
const falhaForm = ref<ErroApi | null>(null);
const salvando = ref(false);

const confirmandoExclusao = ref<ItemConta | null>(null);
const excluindo = ref(false);
const falhaExclusao = ref<ErroApi | null>(null);

function abrirNovo() {
  modo.value = "novo";
  contaEditando.value = null;
  nome.value = "";
  tipo.value = "corrente";
  saldoInicial.value = "";
  errosCampo.value = {};
  falhaForm.value = null;
  falhaExclusao.value = null;
}

function abrirEdicao(conta: ItemConta) {
  modo.value = "editar";
  contaEditando.value = conta;
  nome.value = conta.nome;
  tipo.value = conta.tipo;
  saldoInicial.value = "";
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

  let saldoInicialCents = 0;
  if (modo.value === "novo") {
    const texto = saldoInicial.value.trim();
    if (texto) {
      const centavos = paraCentavos(texto);
      if (centavos === null) {
        errosCampo.value = { saldoInicialCents: "Valor inválido (ex.: 1.200,00)." };
        return;
      }
      saldoInicialCents = centavos;
    }
  }

  const base: EntradaConta = {
    nome: nome.value.trim(),
    tipo: tipo.value,
    saldoInicialCents,
  };

  salvando.value = true;
  try {
    if (modo.value === "novo") {
      await criar(base);
      toast.mostrar("Conta criada.", "sucesso");
    } else if (contaEditando.value) {
      await editar(contaEditando.value.id, {
        ...base,
        saldoInicialCents: contaEditando.value.saldoInicialCents,
      });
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
    toast.mostrar("Conta excluída.", "sucesso");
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
      <SectionTitle eyebrow="Suas contas" titulo="Saldo por conta">
        <template #acao>
          <UiButton variante="light" @click="abrirNovo">Nova conta</UiButton>
        </template>
      </SectionTitle>
      <span id="titulo-contas" class="sr-only">Saldo por conta</span>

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
      <form novalidate class="space-y-4" @submit.prevent="salvar">
        <div>
          <label for="conta-nome" class="mb-1 block text-xs font-bold">Nome</label>
          <input
            id="conta-nome"
            v-model="nome"
            type="text"
            autocomplete="off"
            required
            class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
            :class="errosCampo.nome ? 'border-rose-500' : 'border-zinc-950'"
            :aria-invalid="errosCampo.nome ? 'true' : undefined"
            :aria-describedby="errosCampo.nome ? 'erro-nome-conta' : undefined"
          />
          <p
            v-if="errosCampo.nome"
            id="erro-nome-conta"
            class="mt-1 text-xs font-bold text-rose-700"
          >
            {{ errosCampo.nome }}
          </p>
        </div>

        <div>
          <label for="conta-tipo" class="mb-1 block text-xs font-bold">Tipo</label>
          <select
            id="conta-tipo"
            v-model="tipo"
            required
            class="w-full rounded-xl border-2 border-zinc-950 bg-white px-3 py-2.5 text-sm"
            :aria-invalid="errosCampo.tipo ? 'true' : undefined"
            :aria-describedby="errosCampo.tipo ? 'erro-tipo-conta' : undefined"
          >
            <option v-for="opcao in TIPOS" :key="opcao" :value="opcao">
              {{ ROTULOS[opcao] ?? opcao }}
            </option>
          </select>
          <p
            v-if="errosCampo.tipo"
            id="erro-tipo-conta"
            class="mt-1 text-xs font-bold text-rose-700"
          >
            {{ errosCampo.tipo }}
          </p>
        </div>

        <div v-if="modo === 'novo'">
          <label for="conta-saldo-inicial" class="mb-1 block text-xs font-bold">
            Saldo inicial
            <span class="font-normal text-zinc-600">(opcional)</span>
          </label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-bold text-zinc-600"
              aria-hidden="true"
            >
              R$
            </span>
            <input
              id="conta-saldo-inicial"
              v-model="saldoInicial"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              placeholder="0,00"
              class="w-full rounded-xl border-2 bg-white py-2.5 pl-10 pr-3 font-mono-num text-sm"
              :class="errosCampo.saldoInicialCents ? 'border-rose-500' : 'border-zinc-950'"
              :aria-invalid="errosCampo.saldoInicialCents ? 'true' : undefined"
              :aria-describedby="errosCampo.saldoInicialCents ? 'erro-saldo-inicial' : undefined"
            />
          </div>
          <p
            v-if="errosCampo.saldoInicialCents"
            id="erro-saldo-inicial"
            class="mt-1 text-xs font-bold text-rose-700"
          >
            {{ errosCampo.saldoInicialCents }}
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

        <div class="flex flex-wrap justify-end gap-3 pt-1">
          <UiButton variante="light" @click="fecharModal">Cancelar</UiButton>
          <UiButton variante="dark" tipo="submit" :carregando="salvando">
            {{ modo === "editar" ? "Salvar alterações" : "Criar conta" }}
          </UiButton>
        </div>
      </form>
    </ModalDialog>

    <!-- Confirmação de exclusão -->
    <ModalDialog
      :aberto="confirmandoExclusao !== null"
      titulo="Excluir conta?"
      eyebrow="Confirmar"
      @fechar="confirmandoExclusao = null"
    >
      <p class="text-sm text-zinc-700">
        A conta <strong>{{ confirmandoExclusao?.nome }}</strong> será removida. Lançamentos já
        registrados nela permanecem no histórico.
      </p>
      <div class="mt-6 flex flex-wrap justify-end gap-3">
        <UiButton variante="light" @click="confirmandoExclusao = null">Cancelar</UiButton>
        <UiButton variante="dark" :carregando="excluindo" @click="confirmarExclusao">
          Excluir conta
        </UiButton>
      </div>
    </ModalDialog>
  </div>
</template>
