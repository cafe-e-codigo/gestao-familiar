import { useSyncExternalStore } from "react";

export interface Store<T extends object> {
  getState: () => T;
  setState: (partial: Partial<T> | ((estado: T) => Partial<T>)) => void;
  subscribe: (ouvinte: () => void) => () => void;
  useStore: () => T;
}

/**
 * Store externo mínimo (substituto leve do Pinia): estado imutável por
 * snapshot + `useSyncExternalStore`, utilizável dentro e fora de componentes.
 */
export function createStore<T extends object>(inicial: T): Store<T> {
  let estado = inicial;
  const ouvintes = new Set<() => void>();

  const getState = (): T => estado;

  const subscribe = (ouvinte: () => void): (() => void) => {
    ouvintes.add(ouvinte);
    return () => {
      ouvintes.delete(ouvinte);
    };
  };

  const setState = (partial: Partial<T> | ((atual: T) => Partial<T>)): void => {
    const proximo = typeof partial === "function" ? partial(estado) : partial;
    estado = { ...estado, ...proximo };
    for (const ouvinte of ouvintes) ouvinte();
  };

  const useStore = (): T => useSyncExternalStore(subscribe, getState, getState);

  return { getState, setState, subscribe, useStore };
}
