import { createStore } from "./createStore";

export type TomToast = "sucesso" | "erro" | "info";

export interface MensagemToast {
  id: number;
  texto: string;
  tom: TomToast;
}

export interface ToastEstado {
  mensagens: MensagemToast[];
}

let proximoId = 1;

/**
 * SPEC-UI §4.1/§6 A9 — `ToastLive`: `role="status"` + `aria-live="polite"`,
 * nunca rouba foco. Erros de formulário são inline, nunca só toast (§7).
 */
export const toastStore = createStore<ToastEstado>({ mensagens: [] });

export const toast = {
  mostrar(texto: string, tom: TomToast = "info") {
    const id = proximoId++;
    toastStore.setState((estado) => ({
      mensagens: [...estado.mensagens, { id, texto, tom }],
    }));
    setTimeout(() => toast.apagar(id), 5000);
  },
  apagar(id: number) {
    toastStore.setState((estado) => ({
      mensagens: estado.mensagens.filter((mensagem) => mensagem.id !== id),
    }));
  },
};

export function useToastStore(): ToastEstado {
  return toastStore.useStore();
}
