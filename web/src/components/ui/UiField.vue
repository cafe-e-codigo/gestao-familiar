<script setup lang="ts">
defineProps<{
  id?: string;
  label: string;
  opcional?: boolean;
  hint?: string;
  erro?: string;
  erroId?: string;
}>();
</script>

<template>
  <div>
    <label :for="id" class="mb-1.5 block text-xs font-bold text-zinc-900">
      {{ label }}
      <span v-if="opcional" class="font-normal text-zinc-600">(opcional)</span>
    </label>
    <slot />
    <p v-if="erro" :id="erroId" class="mt-1 text-xs font-bold text-rose-700">
      {{ erro }}
    </p>
    <p v-else-if="hint" class="mt-1 text-[11px] text-zinc-600">
      {{ hint }}
    </p>
  </div>
</template>
