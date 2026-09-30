<script setup lang="ts">
import { ref } from "vue";
import { ErroApi } from "@/api/http";
import { corCategoria, iconeCategoria, icones } from "@/app/icons";
import {
  categorias as apiCategorias,
  type EntradaCategoria,
  type ItemCategoria,
} from "@/api/modules/categorias";
import { useCatalogosStore } from "@/stores/catalogos";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";
import EmptyState from "@/components/ui/EmptyState.vue";
import ErroEstado from "@/components/ui/ErroEstado.vue";
import ModalDialog from "@/components/ui/ModalDialog.vue";
import SectionTitle from "@/components/ui/SectionTitle.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiSkeleton from "@/components/ui/UiSkeleton.vue";

/**
 * SPEC-UI §4.2-7 — /categorias: CRUD completo.
 * Ícone e cor são propriedade de APRESENTAÇÃO do front (§2.5): calculados a
 * partir do `id`, nunca gravados no contrato.
 */
const catalogos = useCatalogosStore();
const invalidacao = useInvalidacaoStore();
const toast = useToastStore();

const modo = ref<"novo" | "editar" | null>(null);
const editando = ref<ItemCategoria | null>(null);
const nome = ref("");
const errosCampo = ref<Record<string, string>>({});
const falhaForm = ref<ErroApi | null>(null);
const salvando = ref(false);

const confirmandoExclusao = ref<ItemCategoria | null>(null);
const excluindo = ref(false);
const falhaExclusao = ref<ErroApi | null>(null);

function abrirNovo() {
  modo.value = "novo";
  editando.value = null;
  nome.value = "";
  errosCampo.value = {};
  falhaForm.value = null;
  falhaExclusao.value = null;
}

function abrirEdicao(categoria: ItemCategoria) {
  modo.value = "editar";
  editando.value = categoria;
  nome.value = categoria.nome;
  errosCampo.value = {};
  falhaForm.value = null;
  falhaExclusao.value = null;
}

function fecharModal() {
  modo.value = null;
  editando.value = null;
  falhaForm.value = null;
  errosCampo.value = {};
}

async function salvar() {
  if (salvando.value) return;
  errosCampo.value = {};
  falhaForm.value = null;

  if (!nome.value.trim()) {
    errosCampo.value = { nome: "Informe o nome da categoria." };
    return;
  }

  const entrada: EntradaCategoria = { nome: nome.value.trim() };
  salvando.value = true;
  try {
    if (modo.value === "novo") {
      await apiCategorias.criar(entrada);
      toast.mostrar("Categoria criada.", "sucesso");
    } else if (editando.value) {
      await apiCategorias.atualizar(editando.value.id, entrada);
      toast.mostrar("Categoria atualizada.", "sucesso");
    }
    invalidacao.invalidar(); // INV-UI-1: catálogos + listas re-consultados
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
    await apiCategorias.excluir(alvo.id);
    invalidacao.invalidar();
    confirmandoExclusao.value = null;
    toast.mostrar("Categoria excluída.", "sucesso");
  } catch (falha) {
    const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
    confirmandoExclusao.value = null;
    falhaExclusao.value = erroApi;
    if (erroApi.ehRede || erroApi.status >= 500) {
      toast.mostrar("Falha do servidor. Tente novamente em instantes.", "erro");
    }
  } finally {
    excluindo.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="falhaExclusao && confirmandoExclusao === null"
      class="nb-panel rounded-xl bg-rose-50 px-4 py-3"
      role="alert"
    >
      <p class="text-sm font-bold text-rose-950">
        {{
          falhaExclusao.ehRede || falhaExclusao.status >= 500
            ? "Falha do servidor. Tente novamente em instantes."
            : (falhaExclusao.detail ?? "Não foi possível excluir a categoria.")
        }}
      </p>
      <button
        type="button"
        class="mt-1 rounded-md text-xs font-bold underline underline-offset-4"
        @click="falhaExclusao = null"
      >
        Dispensar aviso
      </button>
    </div>

    <section aria-labelledby="titulo-categorias">
      <SectionTitle eyebrow="Organização" titulo="Suas categorias">
        <template #acao>
          <UiButton variante="dark" @click="abrirNovo">
            <component :is="icones.adicionar" class="h-4 w-4" aria-hidden="true" />
            Nova categoria
          </UiButton>
        </template>
      </SectionTitle>
      <span id="titulo-categorias" class="sr-only">Suas categorias</span>

      <UiSkeleton v-if="catalogos.carregando && catalogos.categorias.length === 0" :linhas="4" />

      <ErroEstado
        v-else-if="catalogos.erro && catalogos.categorias.length === 0"
        :falha="catalogos.erro"
        titulo="Não foi possível carregar as categorias"
        @tentar="catalogos.carregar"
      />

      <EmptyState
        v-else-if="catalogos.categorias.length === 0"
        titulo="Nenhuma categoria cadastrada."
        descricao="Crie a primeira para organizar seus lançamentos."
        :icone="icones.categorias"
      >
        <div class="mt-4">
          <UiButton variante="dark" @click="abrirNovo">Nova categoria</UiButton>
        </div>
      </EmptyState>

      <div v-else class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <article
          v-for="categoria in catalogos.categorias"
          :key="categoria.id"
          class="nb-chip flex items-center gap-3 rounded-xl bg-white p-3"
        >
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            :style="{ backgroundColor: corCategoria(categoria.id) }"
          >
            <component
              :is="iconeCategoria(categoria.nome)"
              class="h-4 w-4 text-zinc-900"
              aria-hidden="true"
            />
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-bold">{{ categoria.nome }}</p>
            <p class="text-[10px] font-medium uppercase tracking-wider text-zinc-600">
              categoria
            </p>
          </div>
          <div class="flex shrink-0 gap-1">
            <button
              type="button"
              class="rounded-md border border-zinc-950 bg-white p-2 transition hover:bg-amber-100"
              :aria-label="`Editar categoria: ${categoria.nome}`"
              title="Editar categoria"
              @click="abrirEdicao(categoria)"
            >
              <component :is="icones.editar" class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="rounded-md border border-zinc-950 bg-white p-2 transition hover:bg-rose-100"
              :aria-label="`Excluir categoria: ${categoria.nome}`"
              title="Excluir categoria"
              @click="confirmandoExclusao = categoria"
            >
              <component :is="icones.excluir" class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </article>
      </div>
    </section>

    <!-- Modal de categoria -->
    <ModalDialog
      :aberto="modo !== null"
      :titulo="modo === 'editar' ? 'Editar categoria' : 'Nova categoria'"
      eyebrow="Ação rápida"
      @fechar="fecharModal"
    >
      <form novalidate class="space-y-4" @submit.prevent="salvar">
        <div>
          <label for="categoria-nome" class="mb-1 block text-xs font-bold">Nome</label>
          <input
            id="categoria-nome"
            v-model="nome"
            type="text"
            autocomplete="off"
            required
            class="w-full rounded-xl border-2 bg-white px-3 py-2.5 text-sm"
            :class="errosCampo.nome ? 'border-rose-500' : 'border-zinc-950'"
            :aria-invalid="errosCampo.nome ? 'true' : undefined"
            :aria-describedby="errosCampo.nome ? 'erro-nome-categoria' : undefined"
          />
          <p
            v-if="errosCampo.nome"
            id="erro-nome-categoria"
            class="mt-1 text-xs font-bold text-rose-700"
          >
            {{ errosCampo.nome }}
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
            {{ modo === "editar" ? "Salvar alterações" : "Criar categoria" }}
          </UiButton>
        </div>
      </form>
    </ModalDialog>

    <!-- Confirmação de exclusão -->
    <ModalDialog
      :aberto="confirmandoExclusao !== null"
      titulo="Excluir categoria?"
      eyebrow="Confirmar"
      @fechar="confirmandoExclusao = null"
    >
      <p class="text-sm text-zinc-700">
        A categoria <strong>{{ confirmandoExclusao?.nome }}</strong> será removida. Lançamentos já
        registrados nela permanecem no histórico.
      </p>
      <div class="mt-6 flex flex-wrap justify-end gap-3">
        <UiButton variante="light" @click="confirmandoExclusao = null">Cancelar</UiButton>
        <UiButton variante="dark" :carregando="excluindo" @click="confirmarExclusao">
          Excluir categoria
        </UiButton>
      </div>
    </ModalDialog>
  </div>
</template>
