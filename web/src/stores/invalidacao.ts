import { defineStore } from "pinia";

/**
 * INV-UI-1 (SPEC-UI §5.3) — invalidação = re-fetch do servidor, nunca replay
 * manual da mutação. Toda mutação POST/PUT/DELETE em `/lancamentos`,
 * `/contas` ou `/categorias` (e os comandos `pagar`/`desfazer-pagamento`)
 * incrementa este token; os composables que leem lista/resumo/contas/catálogos
 * assistem o token e re-consultam a API.
 */
export const useInvalidacaoStore = defineStore("invalidacao", {
  state: () => ({ token: 0 }),
  actions: {
    invalidar() {
      this.token += 1;
    },
  },
});
