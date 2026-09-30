import { defineStore } from "pinia";

export type TomToast = "sucesso" | "erro" | "info";

export interface MensagemToast {
  id: number;
  texto: string;
  tom: TomToast;
}

let proximoId = 1;

/**
 * SPEC-UI §4.1/§6 A9 — `ToastLive`: `role="status"` + `aria-live="polite"`,
 * nunca rouba foco. Erros de formulário são inline, nunca só toast (§7).
 */
export const useToastStore = defineStore("toast", {
  state: () => ({ mensagens: [] as MensagemToast[] }),
  actions: {
    mostrar(texto: string, tom: TomToast = "info") {
      const id = proximoId++;
      this.mensagens.push({ id, texto, tom });
      setTimeout(() => this.apagar(id), 5000);
    },
    apagar(id: number) {
      this.mensagens = this.mensagens.filter((mensagem) => mensagem.id !== id);
    },
  },
});
