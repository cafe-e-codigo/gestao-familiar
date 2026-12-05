<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    id?: string;
    label?: string;
    disabled?: boolean;
  }>(),
  { disabled: false },
);

const emit = defineEmits<{
  "update:modelValue": [valor: boolean];
}>();

function alternar() {
  if (props.disabled) return;
  emit("update:modelValue", !props.modelValue);
}
</script>

<template>
  <div class="inline-flex items-center gap-2.5">
    <button
      :id="id"
      type="button"
      role="switch"
      :aria-checked="modelValue"
      :disabled="disabled"
      class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-[#1f1f23] shadow-[2px_2px_0_#1f1f23] transition-colors"
      :class="[
        modelValue ? 'bg-[#a7f3d0]' : 'bg-[#ece6d8]',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
      ]"
      @click="alternar"
    >
      <span
        class="inline-block h-4 w-4 rounded-full bg-[#1f1f23] transition-transform duration-150"
        :class="modelValue ? 'translate-x-5' : 'translate-x-0.5'"
        aria-hidden="true"
      />
    </button>
    <label
      v-if="label"
      :for="id"
      class="cursor-pointer select-none text-xs font-bold text-zinc-900 sm:text-sm"
    >
      {{ label }}
    </label>
  </div>
</template>
