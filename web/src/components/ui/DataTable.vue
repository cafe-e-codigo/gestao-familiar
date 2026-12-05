<script setup lang="ts">
/**
 * SPEC-UI §4.1 — `DataTable`: tabela de 5 colunas só em desktop
 * (`hidden lg:block`, `Home.tsx:160`; no mobile a lista vira cards).
 * Tabela semântica (`<table>`) — cabeçalho lido por tecnologia assistiva.
 */
defineProps<{ colunas: string[]; resumo: string }>();

/** Proporção ajustada para comportar badge + 3 botões em `lg` sem clipping. */
const LARGURAS = ["27%", "15%", "15%", "13%", "30%"];
</script>

<template>
  <div class="nb-panel hidden overflow-hidden bg-white lg:block">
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
          class="border-b-2 border-dashed border-zinc-900/40 bg-[#f2ede1] text-[10px] font-bold uppercase tracking-wider text-zinc-700"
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
