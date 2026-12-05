<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    id?: string;
    label?: string;
    ariaLabel?: string;
    disabled?: boolean;
  }>(),
  { disabled: false },
);

const emit = defineEmits<{
  "update:modelValue": [valor: boolean];
}>();

function aoAlterar(evento: Event) {
  const input = evento.target as HTMLInputElement;
  emit("update:modelValue", input.checked);
}
</script>

<template>
  <label
    :for="id"
    class="group inline-flex min-h-[28px] select-none items-center gap-2.5"
    :class="disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'"
  >
    <input
      :id="id"
      type="checkbox"
      :checked="modelValue"
      :disabled="disabled"
      :aria-label="ariaLabel ?? label"
      class="peer sr-only"
      @change="aoAlterar"
    />
    <span
      class="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] border-2 border-[#1f1f23] shadow-[2px_2px_0_#1f1f23] transition peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#047857]"
      :class="modelValue ? 'bg-[#a7f3d0]' : 'bg-white group-hover:bg-[#faf7f0]'"
      aria-hidden="true"
    >
      <svg class="h-3.5 w-3.5 text-[#1f1f23]" viewBox="0 0 16 16" fill="none">
        <path
          d="M3 8.5L6.5 12L13 4.5"
          stroke="currentColor"
          stroke-width="2.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="sketch-check-path"
          :class="{ 'sketch-check-path--ativo': modelValue }"
        />
      </svg>
    </span>
    <span v-if="label" class="text-xs font-bold text-zinc-900 sm:text-sm">{{ label }}</span>
  </label>
</template>
