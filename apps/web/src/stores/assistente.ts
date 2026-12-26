import type {
  ContextoAssistente,
  ConversaResumo,
  EtapaProgressoAssistente,
  EventoErroAssistente,
  MensagemIa,
  Problem,
  PropostaHitl,
  RadarResposta,
  TurnoAssistenteResposta,
} from "orcamento-familiar-contracts";
import { ErroApi } from "@/api/http";
import { assistente as apiAssistente } from "@/api/modules/assistente";
import { createStore } from "./createStore";
import { invalidacao } from "./invalidacao";
import { toast } from "./toast";

export function traduzirErroApi(erro: unknown, fallback: string): string {
  if (!(erro instanceof ErroApi)) return fallback;

  if (erro.ehRede) {
    return "Sem conexão ou tempo limite excedido. Tente novamente.";
  }

  switch (erro.status) {
    case 400:
      return erro.errosCampo[0]?.message ?? erro.detail ?? "Dados inválidos na solicitação.";
    case 403:
      return erro.detail ?? "Ação bloqueada por verificação de origem.";
    case 409:
      if (erro.code === "proposta-ja-processada") {
        return erro.detail ?? "Esta proposta já foi processada anteriormente.";
      }
      return erro.detail ?? "Conflito ao processar a solicitação.";
    case 410:
      return (
        erro.detail ??
        "Esta proposta expirou (limite de 10 minutos). Peça ao assistente para gerar uma nova."
      );
    case 429:
      if (erro.code === "cota-excedida") {
        return erro.detail ?? "Limite mensal de uso do assistente atingido.";
      }
      return erro.detail ?? "Muitas requisições em sequência. Aguarde alguns segundos.";
    case 503:
      return (
        erro.detail ??
        "Assistente temporariamente indisponível. O radar financeiro continua funcionando."
      );
    case 504:
      return (
        erro.detail ??
        "O assistente demorou mais que o esperado para responder. Tente novamente."
      );
    default:
      return erro.detail ?? fallback;
  }
}

function traduzirEventoErro(evento: EventoErroAssistente): string {
  const problema: Problem = {
    type: "/problems/assistente-stream",
    title: "Erro do assistente",
    status: evento.status,
    ...(evento.detail != null ? { detail: evento.detail } : {}),
    ...(evento.code != null ? { code: evento.code } : {}),
    ...(evento.errosCampo ? { errors: evento.errosCampo } : {}),
  };
  return traduzirErroApi(
    new ErroApi(evento.status, problema),
    "Não foi possível concluir a resposta do assistente.",
  );
}

/**
 * Fallback para o endpoint normal apenas quando o endpoint de stream
 * inequivocamente não existe (404/405/501). Falhas de rede, timeout, 5xx,
 * stream vazio ou malformado NÃO disparam reenvio automático — isso evita
 * duplicar o turno caso o servidor já tenha persistido a mensagem.
 */
function deveTentarFallbackStream(erro: unknown): boolean {
  if (!(erro instanceof ErroApi)) return false;
  if (erro.ehRede) return false;
  return erro.status === 404 || erro.status === 405 || erro.status === 501;
}

/** Indica que o envio pode ter sido persistido antes da falha (não reenviar às cegas). */
function ehFalhaIncerta(erro: unknown): boolean {
  if (!(erro instanceof ErroApi)) return true;
  if (erro.ehRede) return true;
  return erro.status === 0 || erro.status >= 500;
}

export interface ProgressoAssistenteEstado {
  etapa: EtapaProgressoAssistente;
  detalhe?: string;
}

export interface AssistenteEstado {
  aberta: boolean;
  radar: RadarResposta | null;
  carregandoRadar: boolean;
  erroRadar: string | null;
  conversas: ConversaResumo[];
  carregandoConversas: boolean;
  conversaAtiva: ConversaResumo | null;
  mensagens: MensagemIa[];
  propostas: PropostaHitl[];
  carregandoConversa: boolean;
  enviandoMensagem: boolean;
  progresso: ProgressoAssistenteEstado | null;
  ultimaPergunta: string | null;
  removendoConversa: boolean;
  processandoPropostaId: number | null;
  erroChat: string | null;
  erroProposta: string | null;
  erroPropostaId: number | null;
  /** O último envio falhou de forma ambígua e pode ter sido persistido no servidor. */
  resultadoIncerto: boolean;
}

export const assistenteStore = createStore<AssistenteEstado>({
  aberta: false,
  radar: null,
  carregandoRadar: false,
  erroRadar: null,
  conversas: [],
  carregandoConversas: false,
  conversaAtiva: null,
  mensagens: [],
  propostas: [],
  carregandoConversa: false,
  enviandoMensagem: false,
  progresso: null,
  ultimaPergunta: null,
  removendoConversa: false,
  processandoPropostaId: null,
  erroChat: null,
  erroProposta: null,
  erroPropostaId: null,
  resultadoIncerto: false,
});

function mesclarConversa(nova: ConversaResumo, existente?: ConversaResumo | null): ConversaResumo {
  if (!existente) return nova;
  return { ...nova, titulo: nova.titulo ?? existente.titulo };
}

function atualizarListaConversas(conversa: ConversaResumo) {
  assistenteStore.setState((estado) => {
    const existente = estado.conversas.find((c) => c.id === conversa.id);
    const mesclada = mesclarConversa(conversa, existente);
    if (existente) {
      return {
        conversas: estado.conversas.map((c) => (c.id === conversa.id ? mesclada : c)),
      };
    }
    return { conversas: [mesclada, ...estado.conversas] };
  });
}

function atualizarPropostaLocal(atualizada: PropostaHitl) {
  assistenteStore.setState((estado) => {
    const idx = estado.propostas.findIndex((p) => p.id === atualizada.id);
    if (idx >= 0) {
      const propostas = estado.propostas.slice();
      propostas[idx] = atualizada;
      return { propostas };
    }
    return { propostas: [...estado.propostas, atualizada] };
  });
}

function aplicarTurno(turno: TurnoAssistenteResposta, conversaAlvoId: number) {
  const estado = assistenteStore.getState();
  const aindaAtiva = estado.conversaAtiva?.id === conversaAlvoId;
  const existenteNaLista = estado.conversas.find((c) => c.id === conversaAlvoId) ?? null;
  const conversa = mesclarConversa(
    turno.conversa,
    aindaAtiva ? estado.conversaAtiva : existenteNaLista,
  );
  assistenteStore.setState((atual) => {
    // A conversa ativa pode ter mudado durante o streaming: não sequestrar a tela atual.
    if (atual.conversaAtiva?.id !== conversaAlvoId) return {};
    const idsExistentes = new Set(atual.mensagens.map((m) => m.id));
    const novasMensagens = [turno.mensagemUsuario, turno.mensagemAssistente].filter(
      (mensagem) => !idsExistentes.has(mensagem.id),
    );
    return {
      conversaAtiva: conversa,
      mensagens: [...atual.mensagens, ...novasMensagens],
    };
  });
  atualizarListaConversas(conversa);
  if (assistenteStore.getState().conversaAtiva?.id === conversaAlvoId) {
    for (const prop of turno.propostas) atualizarPropostaLocal(prop);
  }
}

export const assistente = {
  async carregarRadar() {
    if (assistenteStore.getState().carregandoRadar) return;
    assistenteStore.setState({ carregandoRadar: true, erroRadar: null });
    try {
      const radar = await apiAssistente.obterRadar();
      assistenteStore.setState({ radar });
    } catch (erro) {
      assistenteStore.setState({
        erroRadar: traduzirErroApi(erro, "Não foi possível carregar o radar financeiro."),
      });
    } finally {
      assistenteStore.setState({ carregandoRadar: false });
    }
  },

  async selecionarConversa(id: number) {
    assistenteStore.setState({
      carregandoConversa: true,
      erroChat: null,
      erroProposta: null,
      erroPropostaId: null,
      progresso: null,
      ultimaPergunta: null,
      resultadoIncerto: false,
    });
    try {
      const detalhe = await apiAssistente.obterConversa(id);
      assistenteStore.setState({
        conversaAtiva: detalhe.conversa,
        mensagens: detalhe.mensagens,
        propostas: detalhe.propostas,
      });
    } catch (erro) {
      assistenteStore.setState({
        erroChat: traduzirErroApi(erro, "Não foi possível carregar a conversa."),
      });
    } finally {
      assistenteStore.setState({ carregandoConversa: false });
    }
  },

  async carregarConversas() {
    if (assistenteStore.getState().carregandoConversas) return;
    assistenteStore.setState({ carregandoConversas: true });
    try {
      const lista = await apiAssistente.listarConversas();
      assistenteStore.setState({ conversas: lista.itens });
      const estado = assistenteStore.getState();
      if (!estado.conversaAtiva && lista.itens.length > 0) {
        const primeira = lista.itens[0];
        if (primeira) await assistente.selecionarConversa(primeira.id);
      }
    } catch {
      // Silencioso no boot do drawer; usuário pode iniciar nova conversa
    } finally {
      assistenteStore.setState({ carregandoConversas: false });
    }
  },

  novaConversa() {
    assistenteStore.setState({
      conversaAtiva: null,
      mensagens: [],
      propostas: [],
      erroChat: null,
      erroProposta: null,
      erroPropostaId: null,
      progresso: null,
      ultimaPergunta: null,
      resultadoIncerto: false,
    });
  },

  abrir() {
    assistenteStore.setState({ aberta: true });
    const estado = assistenteStore.getState();
    if (!estado.radar && !estado.carregandoRadar) void assistente.carregarRadar();
    if (estado.conversas.length === 0 && !estado.carregandoConversas) {
      void assistente.carregarConversas();
    }
  },

  fechar() {
    assistenteStore.setState({ aberta: false });
  },

  alternar() {
    if (assistenteStore.getState().aberta) assistente.fechar();
    else assistente.abrir();
  },

  async enviarMensagem(conteudo: string, contexto?: ContextoAssistente): Promise<boolean> {
    const texto = conteudo.trim();
    if (!texto || assistenteStore.getState().enviandoMensagem) return false;

    assistenteStore.setState({
      enviandoMensagem: true,
      erroChat: null,
      progresso: null,
      ultimaPergunta: texto,
      resultadoIncerto: false,
    });
    try {
      let conversaId = assistenteStore.getState().conversaAtiva?.id;
      if (!conversaId) {
        const criada = await apiAssistente.criarConversa();
        assistenteStore.setState({ conversaAtiva: criada });
        atualizarListaConversas(criada);
        conversaId = criada.id;
      }
      const conversaAlvoId = conversaId;

      let recebeuEvento = false;
      let finalRecebido = false;
      let erroEvento: EventoErroAssistente | null = null;
      let erroTransporte: unknown = null;

      try {
        await apiAssistente.enviarMensagemStream(
          conversaAlvoId,
          texto,
          contexto,
          (evento) => {
            recebeuEvento = true;
            if (evento.tipo === "progresso") {
              assistenteStore.setState({
                progresso: {
                  etapa: evento.etapa,
                  ...(evento.detalhe ? { detalhe: evento.detalhe } : {}),
                },
              });
              return;
            }
            if (evento.tipo === "final") {
              finalRecebido = true;
              aplicarTurno(evento.turno, conversaAlvoId);
              return;
            }
            erroEvento = evento;
          },
        );
      } catch (erro) {
        erroTransporte = erro;
      }

      if (recebeuEvento) {
        if (erroEvento) {
          const eventoErro: EventoErroAssistente = erroEvento;
          assistenteStore.setState({
            erroChat: traduzirEventoErro(eventoErro),
            resultadoIncerto: eventoErro.status >= 500,
          });
          return false;
        }
        if (!finalRecebido) {
          if (erroTransporte !== null) throw erroTransporte;
          assistenteStore.setState({
            erroChat:
              "A resposta do assistente foi interrompida antes do final. Tente novamente.",
            resultadoIncerto: true,
          });
          return false;
        }
        assistenteStore.setState({ ultimaPergunta: null, resultadoIncerto: false });
        return true;
      }

      // Somente endpoint de stream ausente (404/405/501) usa o endpoint normal.
      // Rede/timeout/5xx/stream vazio/linhas inválidas falham sem reenvio automático.
      if (erroTransporte !== null && deveTentarFallbackStream(erroTransporte)) {
        const turno = await apiAssistente.enviarMensagem(conversaAlvoId, texto, contexto);
        aplicarTurno(turno, conversaAlvoId);
        assistenteStore.setState({ ultimaPergunta: null, resultadoIncerto: false });
        return true;
      }
      if (erroTransporte !== null) throw erroTransporte;
      assistenteStore.setState({
        erroChat:
          "A resposta do assistente chegou vazia ou inválida. Tente novamente.",
        resultadoIncerto: true,
      });
      return false;
    } catch (erro) {
      assistenteStore.setState({
        erroChat: traduzirErroApi(erro, "Não foi possível enviar a mensagem."),
        resultadoIncerto: ehFalhaIncerta(erro),
      });
      return false;
    } finally {
      assistenteStore.setState({ enviandoMensagem: false, progresso: null });
    }
  },

  async removerConversa(id: number): Promise<boolean> {
    if (assistenteStore.getState().removendoConversa) return false;
    assistenteStore.setState({ removendoConversa: true, erroChat: null });
    try {
      await apiAssistente.removerConversa(id);
      assistenteStore.setState((estado) => ({
        conversas: estado.conversas.filter((c) => c.id !== id),
      }));
      const estado = assistenteStore.getState();
      if (estado.conversaAtiva?.id === id) {
        const proxima = estado.conversas[0];
        if (proxima) await assistente.selecionarConversa(proxima.id);
        else assistente.novaConversa();
      }
      toast.mostrar("Conversa excluída.", "sucesso");
      return true;
    } catch (erro) {
      assistenteStore.setState({
        erroChat: traduzirErroApi(erro, "Não foi possível excluir a conversa."),
        ultimaPergunta: null,
        resultadoIncerto: false,
      });
      return false;
    } finally {
      assistenteStore.setState({ removendoConversa: false });
    }
  },

  async limparConversasAntigas(): Promise<number> {
    if (assistenteStore.getState().removendoConversa) return 0;
    const estadoInicial = assistenteStore.getState();
    const ativaId = estadoInicial.conversaAtiva?.id ?? null;
    const alvos = estadoInicial.conversas.filter((c) => c.id !== ativaId);
    if (alvos.length === 0) return 0;

    assistenteStore.setState({ removendoConversa: true, erroChat: null });
    let removidas = 0;
    try {
      for (const conv of alvos) {
        await apiAssistente.removerConversa(conv.id);
        assistenteStore.setState((estado) => ({
          conversas: estado.conversas.filter((c) => c.id !== conv.id),
        }));
        removidas += 1;
      }
      if (removidas > 0) {
        toast.mostrar(
          removidas === 1
            ? "1 conversa antiga excluída."
            : `${removidas} conversas antigas excluídas.`,
          "sucesso",
        );
      }
      return removidas;
    } catch (erro) {
      assistenteStore.setState({
        erroChat: traduzirErroApi(erro, "Não foi possível limpar todas as conversas antigas."),
        ultimaPergunta: null,
        resultadoIncerto: false,
      });
      return removidas;
    } finally {
      assistenteStore.setState({ removendoConversa: false });
    }
  },

  async confirmarProposta(
    propostaId: number,
    payload?: Record<string, unknown>,
  ): Promise<boolean> {
    if (assistenteStore.getState().processandoPropostaId !== null) return false;
    assistenteStore.setState({
      processandoPropostaId: propostaId,
      erroProposta: null,
      erroPropostaId: null,
    });
    try {
      const resposta = await apiAssistente.confirmarProposta(propostaId, payload);
      atualizarPropostaLocal(resposta.proposta);
      invalidacao.invalidar();
      void assistente.carregarRadar();
      toast.mostrar("Ação confirmada e executada com sucesso.", "sucesso");
      return true;
    } catch (erro) {
      const mensagem = traduzirErroApi(erro, "Não foi possível confirmar a proposta.");
      assistenteStore.setState({ erroProposta: mensagem, erroPropostaId: propostaId });
      if (erro instanceof ErroApi && (erro.status === 410 || erro.status === 409)) {
        const estado = assistenteStore.getState();
        const atual = estado.propostas.find((p) => p.id === propostaId);
        if (atual && erro.status === 410) {
          atualizarPropostaLocal({ ...atual, status: "expirada" });
        } else if (estado.conversaAtiva) {
          void assistente.selecionarConversa(estado.conversaAtiva.id);
        }
      }
      return false;
    } finally {
      assistenteStore.setState({ processandoPropostaId: null });
    }
  },

  async cancelarProposta(propostaId: number): Promise<boolean> {
    if (assistenteStore.getState().processandoPropostaId !== null) return false;
    assistenteStore.setState({
      processandoPropostaId: propostaId,
      erroProposta: null,
      erroPropostaId: null,
    });
    try {
      const resposta = await apiAssistente.cancelarProposta(propostaId);
      atualizarPropostaLocal(resposta.proposta);
      toast.mostrar("Proposta cancelada.", "info");
      return true;
    } catch (erro) {
      const mensagem = traduzirErroApi(erro, "Não foi possível cancelar a proposta.");
      assistenteStore.setState({ erroProposta: mensagem, erroPropostaId: propostaId });
      if (erro instanceof ErroApi && (erro.status === 410 || erro.status === 409)) {
        const estado = assistenteStore.getState();
        if (estado.conversaAtiva) void assistente.selecionarConversa(estado.conversaAtiva.id);
      }
      return false;
    } finally {
      assistenteStore.setState({ processandoPropostaId: null });
    }
  },
};

export function useAssistenteStore() {
  const estado = assistenteStore.useStore();
  const radar = estado.radar;
  const totalPendenciasRadar = !radar
    ? 0
    : radar.atrasados.length +
      radar.vencendoEm7Dias.length +
      radar.faturasFechadasNaoPagas.length +
      radar.importacoesFaltantes.length;
  const propostasPendentes = estado.propostas.filter((p) => p.status === "pendente");
  return { ...estado, totalPendenciasRadar, propostasPendentes, ...assistente };
}
