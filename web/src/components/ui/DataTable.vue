<script setup lang="ts">
/**
 * SPEC-UI §4.1 — `DataTable`: tabela de 5 colunas só em desktop
 * (`hidden lg:block`, `Home.tsx:160`; no mobile a lista vira cards).
 * Tabela semântica (`<table>`) — cabeçalho lido por tecnologia assistiva.
 */
defineProps<{ colunas: string[]; resumo: string }>();

/** Proporção `grid-cols-[1.5fr_1fr_1fr_1fr_1.2fr]` do referencial (§3.4). */
const LARGURAS = ["26%", "18%", "18%", "18%", "20%"];
</script>

<template>
  <div class="nb-panel hidden overflow-hidden rounded-2xl bg-white lg:block">
    <table class="w-full table-fixed border-collapse">
      <colgroup>
        <col
          v-for="(coluna, indice) in colunas"
          :key="coluna"
          :style="{ width: LARGURAS[indice] }"
        />
      </colgroup>
      <caption class="sr-only">{{ resumo }}</caption>
      <thead>
        <tr
          class="border-b-2 border-zinc-950 bg-zinc-100 text-[10px] font-bold uppercase tracking-wider text-zinc-600"
        >
          <th
            v-for="(coluna, indice) in colunas"
            :key="coluna"
            scope="col"
            class="px-5 py-3 text-left"
            :class="{ 'text-right': indice === colunas.length - 1 }"
          >
            {{ coluna }}
          </th>
        </tr>
      </thead>
      <tbody><slot /></tbody>
    </table>
  </div>
</template>
