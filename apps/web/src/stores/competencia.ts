import { useDate as obterUtilDate } from "@/composables/useDate";
import { createStore } from "./createStore";

/**
 * SPEC-TECH §5.5 / SPEC-UI §5.4 — regex de competência do cliente.
 * Mês inválido NUNCA sai do navegador; ausente/inválido → mês atual.
 */
export const RE_COMPETENCIA = /^(20\d{2})-(0[1-9]|1[0-2])$/;

export function ehCompetenciaValida(valor: unknown): valor is string {
  return typeof valor === "string" && RE_COMPETENCIA.test(valor);
}

/** INV-A.4 — relógio do cliente isolado em `useDate`; daqui só sai `'YYYY-MM'`. */
export function mesAtual(): string {
  return obterUtilDate().hojeCalendario().slice(0, 7);
}

export interface CompetenciaEstado {
  m: string;
  explicito: boolean;
}

export const competenciaStore = createStore<CompetenciaEstado>({
  m: mesAtual(),
  explicito: false,
});

export const competencia = {
  resolver(query: unknown) {
    if (ehCompetenciaValida(query)) {
      competenciaStore.setState({ m: query, explicito: true });
      return;
    }
    competenciaStore.setState({ m: mesAtual(), explicito: false });
  },
  get m() {
    return competenciaStore.getState().m;
  },
  get explicito() {
    return competenciaStore.getState().explicito;
  },
};

export function useCompetenciaStore(): CompetenciaEstado {
  return competenciaStore.useStore();
}
