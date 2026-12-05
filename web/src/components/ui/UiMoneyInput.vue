<script setup lang="ts">
import { computed, ref } from "vue";
import { extrairCentavosDeDigitos, formatarMascaraBRL } from "@/composables/useMoney";

const props = withDefaults(
  defineProps<{
    modelValue: number | null;
    id?: string;
    name?: string;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    erro?: string;
    erroId?: string;
    permitirNegativo?: boolean;
    ariaLabel?: string;
  }>(),
  {
    placeholder: "0,00",
    required: false,
    disabled: false,
    permitirNegativo: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [valor: number | null];
}>();

const inputRef = ref<HTMLInputElement | null>(null);
const sinalPendenteNegativo = ref(false);

const textoExibido = computed(() => {
  if (props.modelValue === null) {
    return props.permitirNegativo && sinalPendenteNegativo.value ? "-" : "";
  }
  return formatarMascaraBRL(props.modelValue);
});

const TECLAS_NAVEGACAO = new Set([
  "Backspace",
  "Delete",
  "Tab",
  "Escape",
  "Enter",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
]);

function aoPressionarTecla(evento: KeyboardEvent) {
  if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
  if (TECLAS_NAVEGACAO.has(evento.key)) return;
  if (/^\d$/.test(evento.key)) return;

  if (props.permitirNegativo && evento.key === "-") {
    evento.preventDefault();
    if (props.modelValue !== null && props.modelValue !== 0) {
      const invertido = -props.modelValue;
      sinalPendenteNegativo.value = invertido < 0;
      emit("update:modelValue", invertido);
    } else {
      sinalPendenteNegativo.value = !sinalPendenteNegativo.value;
      if (inputRef.value) {
        inputRef.value.value = sinalPendenteNegativo.value ? "-" : "";
      }
    }
    return;
  }

  evento.preventDefault();
}

function aoDigitar(evento: Event) {
  const target = evento.target as HTMLInputElement;
  const texto = target.value;

  if (props.permitirNegativo && texto === "-") {
    sinalPendenteNegativo.value = true;
    emit("update:modelValue", null);
    target.value = "-";
    return;
  }

  const temSinal =
    props.permitirNegativo &&
    (texto.trimStart().startsWith("-") ||
      (sinalPendenteNegativo.value && !texto.includes("+")));

  const base = extrairCentavosDeDigitos(texto, { permitirNegativo: false });
  let proximo: number | null = base;
  if (base !== null && temSinal && base > 0) {
    proximo = -base;
  }

  if (proximo === null) {
    sinalPendenteNegativo.value = props.permitirNegativo && texto.trimStart().startsWith("-");
  } else {
    sinalPendenteNegativo.value = proximo < 0;
  }

  emit("update:modelValue", proximo);
  target.value =
    proximo === null
      ? sinalPendenteNegativo.value && props.permitirNegativo
        ? "-"
        : ""
      : formatarMascaraBRL(proximo);
}

function focus() {
  inputRef.value?.focus();
}

defineExpose({ focus });
</script>

<template>
  <div class="relative flex items-center">
    <span
      class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-bold text-zinc-600"
      aria-hidden="true"
    >
      R$
    </span>
    <input
      :id="id"
      ref="inputRef"
      :value="textoExibido"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      :name="name"
      :placeholder="placeholder"
      :required="required"
      :disabled="disabled"
      :aria-label="ariaLabel"
      class="sketch-input font-mono-num w-full py-2.5 pl-10 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none"
      :class="[
        erro ? 'sketch-input-erro' : '',
        disabled ? 'sketch-input-disabled' : '',
      ]"
      :aria-invalid="erro ? 'true' : undefined"
      :aria-describedby="erro && erroId ? erroId : undefined"
      :aria-errormessage="erro && erroId ? erroId : undefined"
      @keydown="aoPressionarTecla"
      @input="aoDigitar"
    />
  </div>
</template>
