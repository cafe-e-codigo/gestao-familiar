<script setup lang="ts">
import { computed, ref } from "vue";
import { icones } from "@/app/icons";

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null;
    id?: string;
    type?: "text" | "password" | "number" | "date" | "month" | "email";
    placeholder?: string;
    autocomplete?: string;
    name?: string;
    inputmode?: "text" | "decimal" | "numeric" | "email";
    maxlength?: number | string;
    min?: number | string;
    max?: number | string;
    required?: boolean;
    disabled?: boolean;
    erro?: string;
    erroId?: string;
    prefixo?: string;
    mono?: boolean;
    mostrarToggleSenha?: boolean;
  }>(),
  {
    type: "text",
    required: false,
    disabled: false,
    mono: false,
    mostrarToggleSenha: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [valor: string | number];
}>();

const inputRef = ref<HTMLInputElement | null>(null);
const senhaVisivel = ref(false);

const tipoEfetivo = computed(() => {
  if (props.type === "password" && props.mostrarToggleSenha && senhaVisivel.value) {
    return "text";
  }
  return props.type;
});

const ehMonoespacado = computed(
  () =>
    props.mono ||
    props.type === "number" ||
    props.type === "date" ||
    props.type === "month",
);

const temToggleSenha = computed(
  () => props.type === "password" && props.mostrarToggleSenha,
);

function aoDigitar(evento: Event) {
  const target = evento.target as HTMLInputElement;
  if (props.type === "number") {
    emit("update:modelValue", target.value === "" ? "" : Number(target.value));
    return;
  }
  emit("update:modelValue", target.value);
}

function focus() {
  inputRef.value?.focus();
}

defineExpose({ focus });
</script>

<template>
  <div class="relative flex items-center">
    <span
      v-if="prefixo"
      class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-bold text-zinc-600"
      aria-hidden="true"
    >
      {{ prefixo }}
    </span>
    <input
      :id="id"
      ref="inputRef"
      :value="modelValue ?? ''"
      :type="tipoEfetivo"
      :name="name"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      :inputmode="inputmode"
      :maxlength="maxlength"
      :min="min"
      :max="max"
      :required="required"
      :disabled="disabled"
      class="sketch-input w-full py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none"
      :class="[
        prefixo ? 'pl-10' : 'px-3',
        temToggleSenha ? 'pr-10' : 'pr-3',
        ehMonoespacado ? 'font-mono-num' : '',
        erro ? 'sketch-input-erro' : '',
        disabled ? 'sketch-input-disabled' : '',
      ]"
      :aria-invalid="erro ? 'true' : undefined"
      :aria-describedby="erro && erroId ? erroId : undefined"
      :aria-errormessage="erro && erroId ? erroId : undefined"
      @input="aoDigitar"
    />
    <button
      v-if="temToggleSenha"
      type="button"
      class="absolute inset-y-0 right-1.5 my-auto flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-amber-100 hover:text-zinc-950"
      :aria-label="senhaVisivel ? 'Ocultar senha' : 'Mostrar senha'"
      :aria-pressed="senhaVisivel"
      @click="senhaVisivel = !senhaVisivel"
    >
      <component
        :is="senhaVisivel ? icones.olhoFechado : icones.olhoAberto"
        class="h-4 w-4"
        aria-hidden="true"
      />
    </button>
  </div>
</template>
