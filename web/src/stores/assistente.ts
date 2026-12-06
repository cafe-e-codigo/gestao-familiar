import { computed, ref } from "vue";
import { defineStore } from "pinia";
import type {
  ConversaResumo,
  MensagemIa,
  PropostaHitl,
  RadarResposta,
} from "@orcamento-familiar/contracts";
import { ErroApi } from "@/api/http";
import { assistente } from "@/api/modules/assistente";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { useToastStore } from "@/stores/toast";

function traduzirErroApi(erro: unknown, fallback: string): string {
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

export const useAssistenteStore = defineStore("assistente", () => {
  const aberta = ref(false);

  const radar = ref<RadarResposta | null>(null);
  const carregandoRadar = ref(false);
  const erroRadar = ref<string | null>(null);

  const conversas = ref<ConversaResumo[]>([]);
  const carregandoConversas = ref(false);
  const conversaAtiva = ref<ConversaResumo | null>(null);
  const mensagens = ref<MensagemIa[]>([]);
  const propostas = ref<PropostaHitl[]>([]);
  const carregandoConversa = ref(false);

  const enviandoMensagem = ref(false);
  const removendoConversa = ref(false);
  const processandoPropostaId = ref<number | null>(null);

  const erroChat = ref<string | null>(null);
  const erroProposta = ref<string | null>(null);

  const totalPendenciasRadar = computed(() => {
    const r = radar.value;
    if (!r) return 0;
    return (
      r.atrasados.length +
      r.vencendoEm7Dias.length +
      r.faturasFechadasNaoPagas.length +
      r.importacoesFaltantes.length
    );
  });

  const propostasPendentes = computed(() =>
    propostas.value.filter((p) => p.status === "pendente"),
  );

  function atualizarListaConversas(conversa: ConversaResumo) {
    const restantes = conversas.value.filter((c) => c.id !== conversa.id);
    conversas.value = [conversa, ...restantes];
  }

  function atualizarPropostaLocal(atualizada: PropostaHitl) {
    const idx = propostas.value.findIndex((p) => p.id === atualizada.id);
    if (idx >= 0) {
      propostas.value[idx] = atualizada;
    } else {
      propostas.value.push(atualizada);
    }
  }

  async function carregarRadar() {
    if (carregandoRadar.value) return;
    carregandoRadar.value = true;
    erroRadar.value = null;
    try {
      radar.value = await assistente.obterRadar();
    } catch (erro) {
      erroRadar.value = traduzirErroApi(erro, "Não foi possível carregar o radar financeiro.");
    } finally {
      carregandoRadar.value = false;
    }
  }

  async function selecionarConversa(id: number) {
    carregandoConversa.value = true;
    erroChat.value = null;
    erroProposta.value = null;
    try {
      const detalhe = await assistente.obterConversa(id);
      conversaAtiva.value = detalhe.conversa;
      mensagens.value = detalhe.mensagens;
      propostas.value = detalhe.propostas;
    } catch (erro) {
      erroChat.value = traduzirErroApi(erro, "Não foi possível carregar a conversa.");
    } finally {
      carregandoConversa.value = false;
    }
  }

  async function carregarConversas() {
    if (carregandoConversas.value) return;
    carregandoConversas.value = true;
    try {
      const lista = await assistente.listarConversas();
      conversas.value = lista.itens;
      if (!conversaAtiva.value && lista.itens.length > 0) {
        const primeira = lista.itens[0];
        if (primeira) await selecionarConversa(primeira.id);
      }
    } catch {
      // Silencioso no boot do drawer; usuário pode iniciar nova conversa
    } finally {
      carregandoConversas.value = false;
    }
  }

  function novaConversa() {
    conversaAtiva.value = null;
    mensagens.value = [];
    propostas.value = [];
    erroChat.value = null;
    erroProposta.value = null;
  }

  function abrir() {
    aberta.value = true;
    if (!radar.value && !carregandoRadar.value) {
      void carregarRadar();
    }
    if (conversas.value.length === 0 && !carregandoConversas.value) {
      void carregarConversas();
    }
  }

  function fechar() {
    aberta.value = false;
  }

  function alternar() {
    if (aberta.value) fechar();
    else abrir();
  }

  async function enviarMensagem(conteudo: string): Promise<boolean> {
    const texto = conteudo.trim();
    if (!texto || enviandoMensagem.value) return false;

    enviandoMensagem.value = true;
    erroChat.value = null;
    try {
      let conversaId = conversaAtiva.value?.id;
      if (!conversaId) {
        const criada = await assistente.criarConversa();
        conversaAtiva.value = criada;
        atualizarListaConversas(criada);
        conversaId = criada.id;
      }

      const resposta = await assistente.enviarMensagem(conversaId, texto);
      conversaAtiva.value = resposta.conversa;
      atualizarListaConversas(resposta.conversa);
      mensagens.value = [...mensagens.value, resposta.mensagemUsuario, resposta.mensagemAssistente];
      for (const prop of resposta.propostas) {
        atualizarPropostaLocal(prop);
      }
      return true;
    } catch (erro) {
      erroChat.value = traduzirErroApi(erro, "Não foi possível enviar a mensagem.");
      return false;
    } finally {
      enviandoMensagem.value = false;
    }
  }

  async function removerConversa(id: number): Promise<boolean> {
    if (removendoConversa.value) return false;
    removendoConversa.value = true;
    erroChat.value = null;
    const toast = useToastStore();

    try {
      await assistente.removerConversa(id);
      conversas.value = conversas.value.filter((c) => c.id !== id);
      if (conversaAtiva.value?.id === id) {
        const proxima = conversas.value[0];
        if (proxima) {
          await selecionarConversa(proxima.id);
        } else {
          novaConversa();
        }
      }
      toast.mostrar("Conversa excluída.", "sucesso");
      return true;
    } catch (erro) {
      erroChat.value = traduzirErroApi(erro, "Não foi possível excluir a conversa.");
      return false;
    } finally {
      removendoConversa.value = false;
    }
  }

  async function limparConversasAntigas(): Promise<number> {
    if (removendoConversa.value) return 0;
    const ativaId = conversaAtiva.value?.id ?? null;
    const alvos = conversas.value.filter((c) => c.id !== ativaId);
    if (alvos.length === 0) return 0;

    removendoConversa.value = true;
    erroChat.value = null;
    const toast = useToastStore();
    let removidas = 0;

    try {
      for (const conv of alvos) {
        await assistente.removerConversa(conv.id);
        conversas.value = conversas.value.filter((c) => c.id !== conv.id);
        removidas += 1;
      }
      if (removidas > 0) {
        toast.mostrar(
          removidas === 1 ? "1 conversa antiga excluída." : `${removidas} conversas antigas excluídas.`,
          "sucesso",
        );
      }
      return removidas;
    } catch (erro) {
      erroChat.value = traduzirErroApi(erro, "Não foi possível limpar todas as conversas antigas.");
      return removidas;
    } finally {
      removendoConversa.value = false;
    }
  }

  async function confirmarProposta(propostaId: number) {
    if (processandoPropostaId.value !== null) return;
    processandoPropostaId.value = propostaId;
    erroProposta.value = null;

    const invalidacao = useInvalidacaoStore();
    const toast = useToastStore();

    try {
      const resposta = await assistente.confirmarProposta(propostaId);
      atualizarPropostaLocal(resposta.proposta);
      invalidacao.invalidar();
      void carregarRadar();
      toast.mostrar("Ação confirmada e executada com sucesso.", "sucesso");
    } catch (erro) {
      erroProposta.value = traduzirErroApi(erro, "Não foi possível confirmar a proposta.");
      if (erro instanceof ErroApi && (erro.status === 410 || erro.status === 409)) {
        const atual = propostas.value.find((p) => p.id === propostaId);
        if (atual && erro.status === 410) {
          atualizarPropostaLocal({ ...atual, status: "expirada" });
        } else if (conversaAtiva.value) {
          void selecionarConversa(conversaAtiva.value.id);
        }
      }
    } finally {
      processandoPropostaId.value = null;
    }
  }

  async function cancelarProposta(propostaId: number) {
    if (processandoPropostaId.value !== null) return;
    processandoPropostaId.value = propostaId;
    erroProposta.value = null;

    const toast = useToastStore();

    try {
      const resposta = await assistente.cancelarProposta(propostaId);
      atualizarPropostaLocal(resposta.proposta);
      toast.mostrar("Proposta cancelada.", "info");
    } catch (erro) {
      erroProposta.value = traduzirErroApi(erro, "Não foi possível cancelar a proposta.");
      if (erro instanceof ErroApi && (erro.status === 410 || erro.status === 409)) {
        if (conversaAtiva.value) {
          void selecionarConversa(conversaAtiva.value.id);
        }
      }
    } finally {
      processandoPropostaId.value = null;
    }
  }

  return {
    aberta,
    radar,
    carregandoRadar,
    erroRadar,
    conversas,
    carregandoConversas,
    conversaAtiva,
    mensagens,
    propostas,
    propostasPendentes,
    carregandoConversa,
    enviandoMensagem,
    removendoConversa,
    processandoPropostaId,
    erroChat,
    erroProposta,
    totalPendenciasRadar,
    abrir,
    fechar,
    alternar,
    carregarRadar,
    carregarConversas,
    selecionarConversa,
    novaConversa,
    enviarMensagem,
    removerConversa,
    limparConversasAntigas,
    confirmarProposta,
    cancelarProposta,
  };
});
