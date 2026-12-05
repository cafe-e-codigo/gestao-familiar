<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useId, watch } from "vue";
import { icones } from "@/app/icons";
import { useSessaoStore } from "@/stores/session";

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
const tituloId = `ui-dialogo-titulo-${useId()}`;
let focoAnterior: HTMLElement | null = null;
let contabilizado = false;

async function abrir() {
  const elemento = dialogo.value;
  if (!elemento || elemento.open) return;
  focoAnterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (!contabilizado) {
    sessao.abrirForm();
    contabilizado = true;
  }
  elemento.showModal();
  await nextTick();
  cabecalho.value?.focus();
}

function fechar() {
  const elemento = dialogo.value;
  if (elemento?.open) elemento.close();
}

function aoFechar() {
  if (contabilizado) {
    sessao.fecharForm();
    contabilizado = false;
  }
  focoAnterior?.focus();
  focoAnterior = null;
  if (props.aberto) emit("fechar");
}

onMounted(() => {
  if (props.aberto) void abrir();
});

onUnmounted(() => {
  if (contabilizado) {
    sessao.fecharForm();
    contabilizado = false;
  }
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
    :aria-labelledby="tituloId"
    @close="aoFechar"
    @cancel.prevent="fechar"
    @click.self="fechar"
  >
    <div class="nb-panel flex max-h-[85dvh] flex-col overflow-hidden bg-background">
      <div
        class="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 sm:px-6"
      >
        <div class="min-w-0">
          <p class="text-[10px] font-bold uppercase tracking-[.16em] text-zinc-600">
            {{ eyebrow ?? "Ação rápida" }}
          </p>
          <h2
            :id="tituloId"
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

      <div class="ui-dialog-body min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
        <slot />
      </div>

      <div
        v-if="$slots.footer"
        class="shrink-0 border-t border-zinc-200 bg-background px-5 py-4 sm:px-6"
      >
        <slot name="footer" />
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.ui-dialog {
  background: transparent;
  border: 0;
  padding: 8px;
  overflow: visible;
  max-width: 33rem;
  width: calc(100% - 1rem);
  margin: auto;
  color: inherit;
}

.ui-dialog::backdrop {
  background: rgba(24, 24, 27, 0.35);
  backdrop-filter: blur(2px);
}

.ui-dialog-body {
  scrollbar-gutter: stable;
}

/* §8-5 — bottom-sheet no mobile mantendo bordas e sombra completas */
@media (max-width: 639px) {
  .ui-dialog {
    margin: auto 0 0;
    width: 100%;
    max-width: 100%;
    padding: 8px 10px 10px;
  }
}
</style>
