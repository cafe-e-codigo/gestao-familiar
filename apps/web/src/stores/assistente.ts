import type {
  ConversaResumo,
  MensagemIa,
  PropostaHitl,
  RadarResposta,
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
  removendoConversa: boolean;
  processandoPropostaId: number | null;
  erroChat: string | null;
  erroProposta: string | null;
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
  removendoConversa: false,
  processandoPropostaId: null,
  erroChat: null,
  erroProposta: null,
});

function atualizarListaConversas(conversa: ConversaResumo) {
  assistenteStore.setState((estado) => ({
    conversas: [conversa, ...estado.conversas.filter((c) => c.id !== conversa.id)],
  }));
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
    assistenteStore.setState({ carregandoConversa: true, erroChat: null, erroProposta: null });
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

  async enviarMensagem(conteudo: string): Promise<boolean> {
    const texto = conteudo.trim();
    if (!texto || assistenteStore.getState().enviandoMensagem) return false;

    assistenteStore.setState({ enviandoMensagem: true, erroChat: null });
    try {
      let conversaId = assistenteStore.getState().conversaAtiva?.id;
      if (!conversaId) {
        const criada = await apiAssistente.criarConversa();
        assistenteStore.setState({ conversaAtiva: criada });
        atualizarListaConversas(criada);
        conversaId = criada.id;
      }

      const resposta = await apiAssistente.enviarMensagem(conversaId, texto);
      assistenteStore.setState((estado) => ({
        conversaAtiva: resposta.conversa,
        mensagens: [...estado.mensagens, resposta.mensagemUsuario, resposta.mensagemAssistente],
      }));
      atualizarListaConversas(resposta.conversa);
      for (const prop of resposta.propostas) atualizarPropostaLocal(prop);
      return true;
    } catch (erro) {
      assistenteStore.setState({
        erroChat: traduzirErroApi(erro, "Não foi possível enviar a mensagem."),
      });
      return false;
    } finally {
      assistenteStore.setState({ enviandoMensagem: false });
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
      });
      return removidas;
    } finally {
      assistenteStore.setState({ removendoConversa: false });
    }
  },

  async confirmarProposta(propostaId: number) {
    if (assistenteStore.getState().processandoPropostaId !== null) return;
    assistenteStore.setState({ processandoPropostaId: propostaId, erroProposta: null });
    try {
      const resposta = await apiAssistente.confirmarProposta(propostaId);
      atualizarPropostaLocal(resposta.proposta);
      invalidacao.invalidar();
      void assistente.carregarRadar();
      toast.mostrar("Ação confirmada e executada com sucesso.", "sucesso");
    } catch (erro) {
      assistenteStore.setState({
        erroProposta: traduzirErroApi(erro, "Não foi possível confirmar a proposta."),
      });
      if (erro instanceof ErroApi && (erro.status === 410 || erro.status === 409)) {
        const estado = assistenteStore.getState();
        const atual = estado.propostas.find((p) => p.id === propostaId);
        if (atual && erro.status === 410) {
          atualizarPropostaLocal({ ...atual, status: "expirada" });
        } else if (estado.conversaAtiva) {
          void assistente.selecionarConversa(estado.conversaAtiva.id);
        }
      }
    } finally {
      assistenteStore.setState({ processandoPropostaId: null });
    }
  },

  async cancelarProposta(propostaId: number) {
    if (assistenteStore.getState().processandoPropostaId !== null) return;
    assistenteStore.setState({ processandoPropostaId: propostaId, erroProposta: null });
    try {
      const resposta = await apiAssistente.cancelarProposta(propostaId);
      atualizarPropostaLocal(resposta.proposta);
      toast.mostrar("Proposta cancelada.", "info");
    } catch (erro) {
      assistenteStore.setState({
        erroProposta: traduzirErroApi(erro, "Não foi possível cancelar a proposta."),
      });
      if (erro instanceof ErroApi && (erro.status === 410 || erro.status === 409)) {
        const estado = assistenteStore.getState();
        if (estado.conversaAtiva) void assistente.selecionarConversa(estado.conversaAtiva.id);
      }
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
