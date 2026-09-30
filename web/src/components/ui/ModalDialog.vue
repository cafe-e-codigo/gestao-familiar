<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from "vue";
import { icones } from "@/app/icons";
import { useSessaoStore } from "@/stores/session";

/**
 * SPEC-UI §4.1 / §6 A2 — `<dialog>` NATIVO:
 * `showModal()` dá foco preso, `Esc` e retorno de foco ao gatilho de graça
 * (WAI-ARIA APG Dialog). Modal DIRIGIDO POR ROTA (§4.2-5): a página abre por
 * `?novo=1`/`?editar=<id>` e o voltar fecha.
 *
 * Também registra "form aberto" na store de sessão (INV-UI-1.4): 401 com form
 * aberto vira banner, sem redirect.
 */
const props = defineProps<{
  aberto: boolean;
  titulo: string;
  eyebrow?: string;
  rotuloDescricoes?: string;
}>();

const emit = defineEmits<{ fechar: [] }>();

const sessao = useSessaoStore();
const dialogo = ref<HTMLDialogElement | null>(null);
const cabecalho = ref<HTMLHeadingElement | null>(null);
let focoAnterior: HTMLElement | null = null;

async function abrir() {
  const elemento = dialogo.value;
  if (!elemento || elemento.open) return;
  focoAnterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  sessao.abrirForm();
  elemento.showModal();
  await nextTick();
  cabecalho.value?.focus();
}

function fechar() {
  const elemento = dialogo.value;
  if (elemento?.open) elemento.close();
}

function aoFechar() {
  sessao.fecharForm();
  focoAnterior?.focus();
  focoAnterior = null;
  if (props.aberto) emit("fechar");
}

onMounted(() => {
  if (props.aberto) void abrir();
});

watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) void abrir();
    else fechar();
  },
);
</script>

<template>
  <dialog
    ref="dialogo"
    class="ui-dialog"
    aria-labelledby="ui-dialogo-titulo"
    @close="aoFechar"
    @cancel.prevent="fechar"
    @click.self="fechar"
  >
    <div class="nb-panel rounded-t-2xl bg-background p-5 sm:rounded-2xl sm:p-6">
      <div class="mb-6 flex items-start justify-between gap-4">
        <div class="min-w-0">
          <p class="text-[10px] font-bold uppercase tracking-[.16em] text-zinc-600">
            {{ eyebrow ?? "Ação rápida" }}
          </p>
          <h2
            id="ui-dialogo-titulo"
            ref="cabecalho"
            tabindex="-1"
            class="mt-1 font-display text-2xl font-bold outline-none"
          >
            {{ titulo }}
          </h2>
          <p v-if="rotuloDescricoes" class="sr-only">{{ rotuloDescricoes }}</p>
        </div>
        <button
          type="button"
          class="nb-button shrink-0 rounded-lg bg-white p-2"
          aria-label="Fechar"
          @click="fechar"
        >
          <component :is="icones.fechar" class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
.ui-dialog {
  background: transparent;
  border: 0;
  padding: 0;
  max-width: 32rem;
  width: calc(100% - 2rem);
  margin: auto;
  color: inherit;
}

.ui-dialog::backdrop {
  background: rgba(24, 24, 27, 0.35);
  backdrop-filter: blur(2px);
}

/* §8-5 — bottom-sheet no mobile, centralizado em sm+ */
@media (max-width: 639px) {
  .ui-dialog {
    margin: auto 0 0;
    width: 100%;
    max-width: 100%;
  }
}
</style>
