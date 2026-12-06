import type {
  CancelarPropostaResposta,
  ConfirmarPropostaResposta,
  ConversaDetalhe,
  ConversaResumo,
  RadarResposta,
  TurnoAssistenteResposta,
} from "@orcamento-familiar/contracts";
import { requisitar } from "../http";

export interface ListaConversas {
  itens: ConversaResumo[];
}

export const assistente = {
  obterRadar: () => requisitar<RadarResposta>("/api/assistente/radar"),

  listarConversas: () => requisitar<ListaConversas>("/api/assistente/conversas"),

  criarConversa: (titulo?: string) =>
    requisitar<ConversaResumo>("/api/assistente/conversas", {
      metodo: "POST",
      corpo: titulo ? { titulo } : {},
    }),

  obterConversa: (id: number) =>
    requisitar<ConversaDetalhe>(`/api/assistente/conversas/${id}`),

  removerConversa: (id: number) =>
    requisitar<void>(`/api/assistente/conversas/${id}`, {
      metodo: "DELETE",
    }),

  enviarMensagem: (conversaId: number, conteudo: string) =>
    requisitar<TurnoAssistenteResposta>(`/api/assistente/conversas/${conversaId}/mensagens`, {
      metodo: "POST",
      corpo: { conteudo },
      tempoLimiteMs: 35_000,
    }),

  confirmarProposta: (id: number) =>
    requisitar<ConfirmarPropostaResposta>(`/api/assistente/propostas/${id}/confirmar`, {
      metodo: "POST",
    }),

  cancelarProposta: (id: number) =>
    requisitar<CancelarPropostaResposta>(`/api/assistente/propostas/${id}/cancelar`, {
      metodo: "POST",
    }),
};
