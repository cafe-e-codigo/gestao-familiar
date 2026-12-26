import { createStore } from "./createStore";

export interface InvalidacaoEstado {
  token: number;
}

/**
 * INV-UI-1 (SPEC-UI §5.3) — invalidação = re-fetch do servidor, nunca replay
 * manual da mutação.
 */
export const invalidacaoStore = createStore<InvalidacaoEstado>({ token: 0 });

export const invalidacao = {
  invalidar() {
    invalidacaoStore.setState((estado) => ({ token: estado.token + 1 }));
  },
  get token() {
    return invalidacaoStore.getState().token;
  },
};

export function useInvalidacaoStore(): InvalidacaoEstado {
  return invalidacaoStore.useStore();
}
