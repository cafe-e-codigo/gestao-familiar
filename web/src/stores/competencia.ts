import { defineStore } from "pinia";

/**
 * SPEC-TECH §5.5 / SPEC-UI §5.4 — regex de competência do cliente.
 * Mês inválido NUNCA sai do navegador; ausente/inválido → mês atual (relogio
 * do cliente), antes de qualquer chamada de API.
 */
export const RE_COMPETENCIA = /^(20\d{2})-(0[1-9]|1[0-2])$/;

export function ehCompetenciaValida(valor: unknown): valor is string {
  return typeof valor === "string" && RE_COMPETENCIA.test(valor);
}

function mesAtual(): string {
  const agora = new Date();
  const ano = String(agora.getFullYear()).padStart(4, "0");
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  return `${ano}-${mes}`;
}

/**
 * SPEC-UI §5.1 — store `competencia`.
 * P0: o `m` implícito escopa SÓ os cards (`GET /relatorios/resumo?m=`);
 * a lista de `/lancamentos` em P0 é chamada SEM `?m=` (veredito Vision→Lex A3).
 * `?m=` na rota é degrau de deep link — o seletor visível nasce no P1.
 */
export const useCompetenciaStore = defineStore("competencia", {
  state: () => ({
    m: mesAtual(),
    explicito: false,
  }),
  getters: {
    ehValida: (estado): boolean => ehCompetenciaValida(estado.m),
  },
  actions: {
    /**
     * Resolve a competência a partir do querystring antes de chamar a API.
     * `/contas` e `/login` são imunes (não chamam este método).
     */
    resolver(query: unknown) {
      if (ehCompetenciaValida(query)) {
        this.m = query;
        this.explicito = true;
        return;
      }
      this.m = mesAtual();
      this.explicito = false;
    },
  },
});
