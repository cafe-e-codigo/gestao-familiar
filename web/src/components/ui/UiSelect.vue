<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useId, watch } from "vue";
import { icones } from "@/app/icons";

export interface OpcaoSelect {
  valor: string | number;
  rotulo: string;
  descricao?: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null;
    opcoes: OpcaoSelect[];
    id?: string;
    placeholder?: string;
    disabled?: boolean;
    erro?: string;
    erroId?: string;
    searchable?: boolean;
    compacto?: boolean;
    ariaLabel?: string;
  }>(),
  {
    placeholder: "Selecione…",
    disabled: false,
    searchable: false,
    compacto: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [valor: string | number];
}>();

const listboxId = `ui-select-list-${useId()}`;
const triggerRef = ref<HTMLButtonElement | null>(null);
const popoverRef = ref<HTMLDivElement | null>(null);
const buscaRef = ref<HTMLInputElement | null>(null);

const aberto = ref(false);
const busca = ref("");
const indiceAtivo = ref(-1);
const destinoTeleport = ref<string | Element>("body");
const estiloPopover = ref<Record<string, string>>({});

const mostrarBusca = computed(() => props.searchable || props.opcoes.length > 7);

const opcoesFiltradas = computed(() => {
  const termo = busca.value.trim().toLowerCase();
  if (!termo) return props.opcoes;
  return props.opcoes.filter(
    (o) =>
      o.rotulo.toLowerCase().includes(termo) ||
      (o.descricao?.toLowerCase().includes(termo) ?? false),
  );
});

const opcaoSelecionada = computed(
  () => props.opcoes.find((o) => o.valor === props.modelValue) ?? null,
);

function atualizarPosicao() {
  const el = triggerRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const espacoAbaixo = window.innerHeight - rect.bottom;
  const alturaEstimada =
    popoverRef.value?.offsetHeight ||
    Math.min(280, Math.max(120, opcoesFiltradas.value.length * 40 + 48));
  const abrirAcima = espacoAbaixo < alturaEstimada && rect.top > espacoAbaixo;

  estiloPopover.value = {
    position: "fixed",
    left: `${rect.left}px`,
    width: `${Math.max(rect.width, 180)}px`,
    maxWidth: "calc(100vw - 24px)",
    zIndex: "70",
    ...(abrirAcima
      ? { bottom: `${window.innerHeight - rect.top + 6}px` }
      : { top: `${rect.bottom + 6}px` }),
  };
}

async function abrir() {
  if (props.disabled || aberto.value) return;
  destinoTeleport.value = triggerRef.value?.closest("dialog") ?? "body";
  busca.value = "";
  atualizarPosicao();
  aberto.value = true;
  const idxAtual = props.opcoes.findIndex((o) => o.valor === props.modelValue && !o.disabled);
  indiceAtivo.value = idxAtual >= 0 ? idxAtual : props.opcoes.findIndex((o) => !o.disabled);
  await nextTick();
  atualizarPosicao();
  if (mostrarBusca.value) {
    buscaRef.value?.focus();
  }
}

function fechar(devolverFoco = false) {
  if (!aberto.value) return;
  aberto.value = false;
  busca.value = "";
  if (devolverFoco) triggerRef.value?.focus();
}

function alternar() {
  if (aberto.value) fechar(true);
  else void abrir();
}

function selecionar(opcao: OpcaoSelect) {
  if (opcao.disabled) return;
  emit("update:modelValue", opcao.valor);
  fechar(true);
}

function moverAtivo(delta: number) {
  const lista = opcoesFiltradas.value;
  if (lista.length === 0) return;
  let proximo = indiceAtivo.value;
  for (let i = 0; i < lista.length; i += 1) {
    proximo = (proximo + delta + lista.length) % lista.length;
    if (!lista[proximo]?.disabled) {
      indiceAtivo.value = proximo;
      return;
    }
  }
}

function aoTeclar(evento: KeyboardEvent) {
  if (props.disabled) return;
  if (evento.key === "Escape") {
    if (aberto.value) {
      evento.preventDefault();
      evento.stopPropagation();
      fechar(true);
    }
    return;
  }
  if (!aberto.value) {
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp" || evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      void abrir();
    }
    return;
  }
  if (evento.key === "ArrowDown") {
    evento.preventDefault();
    moverAtivo(1);
  } else if (evento.key === "ArrowUp") {
    evento.preventDefault();
    moverAtivo(-1);
  } else if (evento.key === "Enter") {
    evento.preventDefault();
    const alvo = opcoesFiltradas.value[indiceAtivo.value];
    if (alvo) selecionar(alvo);
  }
}

function aoClicarFora(evento: MouseEvent) {
  if (!aberto.value) return;
  const alvo = evento.target as Node | null;
  if (!alvo) return;
  if (triggerRef.value?.contains(alvo) || popoverRef.value?.contains(alvo)) return;
  fechar(false);
}

watch(opcoesFiltradas, () => {
  if (aberto.value) {
    indiceAtivo.value = opcoesFiltradas.value.findIndex((o) => !o.disabled);
    void nextTick(atualizarPosicao);
  }
});

onMounted(() => {
  document.addEventListener("mousedown", aoClicarFora, true);
  window.addEventListener("resize", atualizarPosicao);
  window.addEventListener("scroll", atualizarPosicao, true);
});

onUnmounted(() => {
  document.removeEventListener("mousedown", aoClicarFora, true);
  window.removeEventListener("resize", atualizarPosicao);
  window.removeEventListener("scroll", atualizarPosicao, true);
});

function focus() {
  triggerRef.value?.focus();
}

defineExpose({ focus });
</script>

<template>
  <div class="relative">
    <button
      :id="id"
      ref="triggerRef"
      type="button"
      role="combobox"
      :disabled="disabled"
      :aria-label="ariaLabel"
      :aria-expanded="aberto"
      aria-haspopup="listbox"
      :aria-controls="listboxId"
      :aria-invalid="erro ? 'true' : undefined"
      :aria-describedby="erro && erroId ? erroId : undefined"
      class="sketch-input flex w-full items-center justify-between gap-2 text-left text-zinc-950 focus:outline-none"
      :class="[
        compacto ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2.5 text-sm',
        erro ? 'sketch-input-erro' : '',
        disabled ? 'sketch-input-disabled' : '',
      ]"
      @click="alternar"
      @keydown="aoTeclar"
    >
      <span class="min-w-0 flex-1 truncate" :class="opcaoSelecionada ? 'font-medium' : 'text-zinc-500'">
        {{ opcaoSelecionada?.rotulo ?? placeholder }}
      </span>
      <component
        :is="icones.abrirLista"
        class="h-4 w-4 shrink-0 text-zinc-700 transition-transform duration-150"
        :class="aberto ? 'rotate-180' : ''"
        aria-hidden="true"
      />
    </button>

    <Teleport :to="destinoTeleport">
      <div
        v-if="aberto"
        ref="popoverRef"
        :style="estiloPopover"
        class="sketch-popover fixed z-[70] overflow-hidden p-1.5"
        @keydown="aoTeclar"
      >
        <div v-if="mostrarBusca" class="mb-1.5 px-1 pt-0.5">
          <div class="relative flex items-center">
            <component
              :is="icones.buscar"
              class="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500"
              aria-hidden="true"
            />
            <input
              ref="buscaRef"
              v-model="busca"
              type="text"
              placeholder="Filtrar…"
              class="w-full rounded-lg border-[1.5px] border-zinc-900 bg-[#faf7f0] py-1.5 pl-8 pr-2 text-xs text-zinc-950 placeholder:text-zinc-500 focus:outline-none"
              aria-label="Filtrar opções"
            />
          </div>
        </div>

        <ul
          :id="listboxId"
          role="listbox"
          class="max-h-56 space-y-0.5 overflow-y-auto pr-0.5"
        >
          <li
            v-if="opcoesFiltradas.length === 0"
            class="px-3 py-2 text-xs text-zinc-500"
          >
            Nenhuma opção encontrada.
          </li>
          <li
            v-for="(opcao, idx) in opcoesFiltradas"
            :key="String(opcao.valor)"
            role="option"
            :aria-selected="opcao.valor === modelValue"
            :aria-disabled="opcao.disabled ? 'true' : undefined"
            class="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition sm:text-sm"
            :class="[
              opcao.disabled
                ? 'cursor-not-allowed text-zinc-400'
                : opcao.valor === modelValue
                  ? 'border border-zinc-900 bg-[#a7f3d0] font-bold text-zinc-950'
                  : idx === indiceAtivo
                    ? 'bg-[#f2ede1] text-zinc-950'
                    : 'text-zinc-900 hover:bg-[#faf7f0]',
            ]"
            @mouseenter="indiceAtivo = idx"
            @click="selecionar(opcao)"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate">{{ opcao.rotulo }}</p>
              <p v-if="opcao.descricao" class="truncate text-[11px] font-normal text-zinc-600">
                {{ opcao.descricao }}
              </p>
            </div>
            <component
              :is="icones.confirmar"
              v-if="opcao.valor === modelValue"
              class="h-4 w-4 shrink-0 text-zinc-950"
              aria-hidden="true"
            />
          </li>
        </ul>
      </div>
    </Teleport>
  </div>
</template>
