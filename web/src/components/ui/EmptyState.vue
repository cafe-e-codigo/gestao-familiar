<script setup lang="ts">
import type { Component } from "vue";
import { icones } from "@/app/icons";

/**
 * SPEC-UI §4.2-3 — estado vazio por lista, SEM CTA morto (guardrail 3 de
 * produto). Origem: `Home.tsx:167`.
 */
defineProps<{
  titulo: string;
  descricao?: string;
  icone?: Component;
}>();
</script>

<template>
  <div class="p-6 text-center sm:p-10">
    <component
      :is="icone ?? icones.buscar"
      class="mx-auto h-6 w-6 text-zinc-500"
      aria-hidden="true"
    />
    <p class="mt-3 text-sm font-bold">{{ titulo }}</p>
    <p v-if="descricao" class="mt-1 text-xs text-zinc-600">{{ descricao }}</p>
    <slot />
  </div>
</template>
