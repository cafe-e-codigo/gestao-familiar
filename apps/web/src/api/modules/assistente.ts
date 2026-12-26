import { eventoAssistenteStreamSchema } from "orcamento-familiar-contracts";
import type {
  CancelarPropostaResposta,
  ConfirmarPropostaResposta,
  ContextoAssistente,
  ConversaDetalhe,
  ConversaResumo,
  EventoAssistenteStream,
  RadarResposta,
  TurnoAssistenteResposta,
} from "orcamento-familiar-contracts";
import { requisitar, requisitarStreamNdjson } from "../http";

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

  enviarMensagem: (conversaId: number, conteudo: string, contexto?: ContextoAssistente) =>
    requisitar<TurnoAssistenteResposta>(`/api/assistente/conversas/${conversaId}/mensagens`, {
      metodo: "POST",
      corpo: contexto ? { conteudo, contexto } : { conteudo },
      tempoLimiteMs: 35_000,
    }),

  enviarMensagemStream: (
    conversaId: number,
    conteudo: string,
    contexto: ContextoAssistente | undefined,
    onEvento: (evento: EventoAssistenteStream) => void,
  ) =>
    requisitarStreamNdjson<EventoAssistenteStream>(
      `/api/assistente/conversas/${conversaId}/mensagens/stream`,
      {
        corpo: contexto ? { conteudo, contexto } : { conteudo },
        tempoLimiteMs: 45_000,
        validarEvento: (valor) => {
          const resultado = eventoAssistenteStreamSchema.safeParse(valor);
          return resultado.success ? resultado.data : null;
        },
        onEvento,
      },
    ),

  confirmarProposta: (id: number, payload?: Record<string, unknown>) =>
    requisitar<ConfirmarPropostaResposta>(`/api/assistente/propostas/${id}/confirmar`, {
      metodo: "POST",
      corpo: payload ? { payload } : {},
    }),

  cancelarProposta: (id: number) =>
    requisitar<CancelarPropostaResposta>(`/api/assistente/propostas/${id}/cancelar`, {
      metodo: "POST",
    }),
};
