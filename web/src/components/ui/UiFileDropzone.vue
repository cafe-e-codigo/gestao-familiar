<script setup lang="ts">
import { computed, ref } from "vue";
import { icones } from "@/app/icons";

const props = withDefaults(
  defineProps<{
    modelValue: File | null;
    id?: string;
    accept?: string;
    titulo?: string;
    subtitulo?: string;
    erro?: string;
  }>(),
  {
    titulo: "Clique para escolher ou solte o arquivo aqui",
    subtitulo: "Formatos aceitos: .pdf ou .xlsx (máximo 10 MB)",
  },
);

const emit = defineEmits<{
  "update:modelValue": [arquivo: File | null];
}>();

const inputRef = ref<HTMLInputElement | null>(null);
const arrastando = ref(false);

const tamanhoFormatado = computed(() => {
  const arq = props.modelValue;
  if (!arq) return "";
  if (arq.size < 1024) return `${arq.size} B`;
  if (arq.size < 1024 * 1024) return `${(arq.size / 1024).toFixed(1)} KB`;
  return `${(arq.size / (1024 * 1024)).toFixed(2)} MB`;
});

function aoSelecionar(evento: Event) {
  const input = evento.target as HTMLInputElement;
  emit("update:modelValue", input.files?.[0] ?? null);
}

function aoSoltar(evento: DragEvent) {
  arrastando.value = false;
  const arq = evento.dataTransfer?.files?.[0] ?? null;
  if (arq) emit("update:modelValue", arq);
}

function limpar() {
  if (inputRef.value) inputRef.value.value = "";
  emit("update:modelValue", null);
}
</script>

<template>
  <div>
    <div
      class="sketch-hachure relative rounded-xl border-2 border-dashed p-4 text-center transition"
      :class="[
        erro
          ? 'border-rose-600 bg-rose-50'
          : arrastando
            ? 'border-[#1f1f23] bg-[#a7f3d0]/40'
            : 'border-[#1f1f23] bg-white hover:bg-[#faf7f0]',
      ]"
      @dragover.prevent="arrastando = true"
      @dragleave.prevent="arrastando = false"
      @drop.prevent="aoSoltar"
    >
      <input
        :id="id"
        ref="inputRef"
        type="file"
        :accept="accept"
        class="sr-only"
        @change="aoSelecionar"
      />

      <div
        v-if="!modelValue"
        class="flex cursor-pointer flex-col items-center gap-2 py-1"
        @click="inputRef?.click()"
      >
        <span class="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#1f1f23] bg-[#fde68a] shadow-[2px_2px_0_#1f1f23]">
          <component :is="icones.upload" class="h-5 w-5 text-[#1f1f23]" aria-hidden="true" />
        </span>
        <span class="text-xs font-bold text-zinc-950 underline-offset-2 hover:underline">
          {{ titulo }}
        </span>
        <p class="text-[11px] text-zinc-600">{{ subtitulo }}</p>
      </div>

      <div v-else class="flex items-center justify-between gap-3 text-left">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#1f1f23] bg-[#a7f3d0]">
            <component :is="icones.confirmar" class="h-4 w-4 text-[#1f1f23]" aria-hidden="true" />
          </span>
          <div class="min-w-0">
            <p class="truncate text-xs font-bold text-zinc-950">{{ modelValue.name }}</p>
            <p class="font-mono-num text-[11px] text-zinc-600">{{ tamanhoFormatado }}</p>
          </div>
        </div>
        <button
          type="button"
          class="nb-chip shrink-0 bg-white px-2.5 py-1 text-xs font-bold text-zinc-900 hover:bg-rose-100"
          @click="limpar"
        >
          Trocar
        </button>
      </div>
    </div>
  </div>
</template>
