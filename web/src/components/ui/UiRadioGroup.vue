<script setup lang="ts">
export interface OpcaoRadio {
  valor: string | number;
  rotulo: string;
  descricao?: string;
  tom?: "mint" | "rose" | "amber" | "ink";
}

const props = withDefaults(
  defineProps<{
    modelValue: string | number;
    opcoes: OpcaoRadio[];
    variante?: "pills" | "classic";
    colunas?: 2 | 3;
    ariaLabel?: string;
  }>(),
  { variante: "pills", colunas: 2 },
);

const emit = defineEmits<{
  "update:modelValue": [valor: string | number];
}>();

function classeTomAtivo(tom: OpcaoRadio["tom"]): string {
  switch (tom) {
    case "rose":
      return "bg-rose-200 text-rose-950";
    case "amber":
      return "bg-[#fde68a] text-amber-950";
    case "ink":
      return "bg-[#1f1f23] text-white";
    default:
      return "bg-[#a7f3d0] text-emerald-950";
  }
}

function aoTeclar(evento: KeyboardEvent, idxAtual: number) {
  if (evento.key !== "ArrowRight" && evento.key !== "ArrowDown" && evento.key !== "ArrowLeft" && evento.key !== "ArrowUp") {
    return;
  }
  evento.preventDefault();
  const delta = evento.key === "ArrowRight" || evento.key === "ArrowDown" ? 1 : -1;
  const proximo = (idxAtual + delta + props.opcoes.length) % props.opcoes.length;
  const alvo = props.opcoes[proximo];
  if (alvo) emit("update:modelValue", alvo.valor);
}
</script>

<template>
  <div
    role="radiogroup"
    :aria-label="ariaLabel"
    :class="
      variante === 'pills'
        ? ['grid gap-2', colunas === 3 ? 'grid-cols-3' : 'grid-cols-2']
        : 'space-y-2'
    "
  >
    <template v-if="variante === 'pills'">
      <button
        v-for="(opcao, idx) in opcoes"
        :key="String(opcao.valor)"
        type="button"
        role="radio"
        :aria-checked="modelValue === opcao.valor"
        class="nb-chip min-w-0 py-2.5 text-center text-xs font-bold leading-snug transition sm:px-3 sm:py-3 sm:text-sm"
        :class="[
          colunas === 3 ? 'px-1.5 whitespace-nowrap' : 'px-2 break-words',
          modelValue === opcao.valor
            ? classeTomAtivo(opcao.tom)
            : 'bg-white text-zinc-700 opacity-80 hover:opacity-100',
        ]"
        @click="emit('update:modelValue', opcao.valor)"
        @keydown="aoTeclar($event, idx)"
      >
        {{ opcao.rotulo }}
      </button>
    </template>

    <template v-else>
      <button
        v-for="(opcao, idx) in opcoes"
        :key="String(opcao.valor)"
        type="button"
        role="radio"
        :aria-checked="modelValue === opcao.valor"
        class="flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition"
        :class="
          modelValue === opcao.valor
            ? 'border-[#1f1f23] bg-[#faf7f0] shadow-[2px_2px_0_#1f1f23]'
            : 'border-zinc-300 bg-white hover:border-[#1f1f23]'
        "
        @click="emit('update:modelValue', opcao.valor)"
        @keydown="aoTeclar($event, idx)"
      >
        <span
          class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[#1f1f23] bg-white"
          aria-hidden="true"
        >
          <span
            v-if="modelValue === opcao.valor"
            class="h-2.5 w-2.5 rounded-full bg-[#1f1f23]"
          />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-bold text-zinc-950">{{ opcao.rotulo }}</span>
          <span v-if="opcao.descricao" class="block text-xs text-zinc-600">{{ opcao.descricao }}</span>
        </span>
      </button>
    </template>
  </div>
</template>
