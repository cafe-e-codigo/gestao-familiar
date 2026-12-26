import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ConversaResumo,
  MensagemIa,
  PropostaHitl,
  TurnoAssistenteResposta,
} from "orcamento-familiar-contracts";
import { ErroApi } from "../src/api/http";

const mocks = vi.hoisted(() => ({
  obterRadar: vi.fn(),
  listarConversas: vi.fn(),
  criarConversa: vi.fn(),
  obterConversa: vi.fn(),
  removerConversa: vi.fn(),
  enviarMensagem: vi.fn(),
  enviarMensagemStream: vi.fn(),
  confirmarProposta: vi.fn(),
  cancelarProposta: vi.fn(),
}));

vi.mock("@/api/modules/assistente", () => ({ assistente: mocks }));

import {
  assistente,
  assistenteStore,
  type AssistenteEstado,
} from "../src/stores/assistente";

const DATA = "2026-12-26T10:00:00Z";

function estadoInicial(): AssistenteEstado {
  return {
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
  };
}

function conversa(id: number, over: Partial<ConversaResumo> = {}): ConversaResumo {
  return {
    id,
    titulo: null,
    criadoEm: DATA,
    atualizadoEm: DATA,
    ...over,
  };
}

function mensagem(
  id: number,
  conversaId: number,
  papel: MensagemIa["papel"],
  conteudo: string,
): MensagemIa {
  return {
    id,
    conversaId,
    papel,
    conteudo,
    modelo: null,
    tokensEntrada: null,
    tokensSaida: null,
    custoEstimadoCentavos: 0,
    latenciaMs: null,
    criadoEm: DATA,
  };
}

function proposta(id: number, conversaId = 1): PropostaHitl {
  return {
    id,
    conversaId,
    acao: "pagar_lancamento",
    payloadSnapshot: { lancamentoId: 9 },
    payloadHash: "hash-" + String(id),
    resumoLegivel: "Pagar lançamento 9",
    destaqueAtencao: false,
    status: "pendente",
    chaveIdempotencia: "idem-" + String(id),
    expiraEm: "2026-12-26T10:10:00Z",
    executadaEm: null,
    criadoEm: DATA,
  };
}

function turno(
  conv: ConversaResumo,
  over: {
    mensagemUsuarioId?: number;
    mensagemAssistenteId?: number;
    propostas?: PropostaHitl[];
  } = {},
): TurnoAssistenteResposta {
  const usuarioId = over.mensagemUsuarioId ?? 1;
  const assistenteId = over.mensagemAssistenteId ?? 2;
  return {
    conversa: conv,
    mensagemUsuario: mensagem(usuarioId, conv.id, "usuario", "Pergunta"),
    mensagemAssistente: mensagem(assistenteId, conv.id, "assistente", "Resposta"),
    propostas: over.propostas ?? [],
  };
}

function problema(status: number, over: Record<string, unknown> = {}) {
  return {
    type: "/problems/erro",
    title: "Erro",
    status,
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  assistenteStore.setState(estadoInicial());
});

describe("assistente store — envio por stream", () => {
  it("aplica progresso e turno final, deduplicando mensagens por id", async () => {
    const conv = conversa(1, { titulo: "Original" });
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    const resposta = turno(conv, { propostas: [proposta(7)] });
    let progressoVisto: string | null = null;

    mocks.enviarMensagemStream.mockImplementationOnce(
      async (
        _conversaId: number,
        _texto: string,
        _contexto: unknown,
        onEvento: (evento: unknown) => void,
      ) => {
        onEvento({
          tipo: "progresso",
          etapa: "consultando_dados",
          detalhe: "Consultando dados",
        });
        progressoVisto = assistenteStore.getState().progresso?.etapa ?? null;
        // Mesmo turno chega duas vezes: deduplicação por id evita aplicar mensagem duplicada.
        onEvento({ tipo: "final", turno: resposta });
        onEvento({ tipo: "final", turno: resposta });
      },
    );

    const ok = await assistente.enviarMensagem("Quanto gastei?", { rota: "/visao-geral" });

    expect(ok).toBe(true);
    expect(progressoVisto).toBe("consultando_dados");
    const estado = assistenteStore.getState();
    expect(estado.progresso).toBeNull();
    expect(estado.enviandoMensagem).toBe(false);
    expect(estado.erroChat).toBeNull();
    expect(estado.resultadoIncerto).toBe(false);
    expect(estado.mensagens.map((m) => m.id)).toEqual([1, 2]);
    expect(estado.propostas.map((p) => p.id)).toEqual([7]);
    expect(estado.conversaAtiva?.titulo).toBe("Original");
    expect(estado.conversas.find((c) => c.id === 1)?.titulo).toBe("Original");
  });

  it("cria conversa nova e envia o contexto ao stream", async () => {
    const criada = conversa(9);
    const resposta = turno(conversa(9, { titulo: "Resumo do mês" }));
    mocks.criarConversa.mockResolvedValueOnce(criada);
    mocks.enviarMensagemStream.mockImplementationOnce(
      async (
        _id: number,
        _texto: string,
        _contexto: unknown,
        onEvento: (evento: unknown) => void,
      ) => {
        onEvento({ tipo: "final", turno: resposta });
      },
    );

    const ok = await assistente.enviarMensagem("Quanto gastei?", {
      rota: "/cartoes",
      competencia: "2026-12",
      cartaoId: 4,
    });

    expect(ok).toBe(true);
    expect(mocks.criarConversa).toHaveBeenCalledTimes(1);
    expect(mocks.enviarMensagemStream).toHaveBeenCalledWith(
      9,
      "Quanto gastei?",
      { rota: "/cartoes", competencia: "2026-12", cartaoId: 4 },
      expect.any(Function),
    );
    const estado = assistenteStore.getState();
    expect(estado.conversaAtiva).toMatchObject({ id: 9, titulo: "Resumo do mês" });
    expect(estado.conversas.map((c) => c.id)).toEqual([9]);
    expect(estado.mensagens).toHaveLength(2);
  });
});

describe("assistente store — fallback restrito da stream", () => {
  it.each([404, 405, 501])(
    "usa endpoint normal quando o stream responde HTTP %i (endpoint ausente)",
    async (status) => {
      const conv = conversa(1);
      assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
      mocks.enviarMensagemStream.mockRejectedValueOnce(
        new ErroApi(status, problema(status, { detail: "Stream não suportado" })),
      );
      mocks.enviarMensagem.mockResolvedValueOnce(turno(conv));

      const ok = await assistente.enviarMensagem("Oi", { rota: "/" });

      expect(ok).toBe(true);
      expect(mocks.enviarMensagem).toHaveBeenCalledTimes(1);
      expect(mocks.enviarMensagem).toHaveBeenCalledWith(1, "Oi", { rota: "/" });
      const estado = assistenteStore.getState();
      expect(estado.mensagens.map((m) => m.id)).toEqual([1, 2]);
      expect(estado.erroChat).toBeNull();
      expect(estado.resultadoIncerto).toBe(false);
    },
  );

  it("não repete o turno quando a stream finaliza e depois falha o transporte", async () => {
    const conv = conversa(1);
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    mocks.enviarMensagemStream.mockImplementationOnce(
      async (
        _id: number,
        _texto: string,
        _contexto: unknown,
        onEvento: (evento: unknown) => void,
      ) => {
        onEvento({ tipo: "final", turno: turno(conv) });
        throw new ErroApi(0, null, true);
      },
    );

    const ok = await assistente.enviarMensagem("Oi");

    expect(ok).toBe(true);
    expect(mocks.enviarMensagem).not.toHaveBeenCalled();
    expect(assistenteStore.getState().mensagens.map((m) => m.id)).toEqual([1, 2]);
  });

  it("não faz fallback em HTTP 500 e marca o envio como incerto", async () => {
    const conv = conversa(1);
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    mocks.enviarMensagemStream.mockRejectedValueOnce(
      new ErroApi(500, problema(500, { detail: "Falha interna" })),
    );

    const ok = await assistente.enviarMensagem("Oi");

    expect(ok).toBe(false);
    expect(mocks.enviarMensagem).not.toHaveBeenCalled();
    const estado = assistenteStore.getState();
    expect(estado.erroChat).toBe("Falha interna");
    expect(estado.resultadoIncerto).toBe(true);
    expect(estado.mensagens).toEqual([]);
  });

  it("não faz fallback em erro de rede/timeout e mantém a pergunta para retry seguro", async () => {
    const conv = conversa(1);
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    mocks.enviarMensagemStream.mockRejectedValueOnce(new ErroApi(0, null, true));

    const ok = await assistente.enviarMensagem("Oi");

    expect(ok).toBe(false);
    expect(mocks.enviarMensagem).not.toHaveBeenCalled();
    const estado = assistenteStore.getState();
    expect(estado.erroChat).toContain("Sem conexão ou tempo limite excedido");
    expect(estado.resultadoIncerto).toBe(true);
    expect(estado.ultimaPergunta).toBe("Oi");
  });

  it("não faz fallback quando o stream fecha vazio ou com linhas inválidas", async () => {
    const conv = conversa(1);
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    mocks.enviarMensagemStream.mockResolvedValueOnce(undefined);

    const ok = await assistente.enviarMensagem("Oi");

    expect(ok).toBe(false);
    expect(mocks.enviarMensagem).not.toHaveBeenCalled();
    const estado = assistenteStore.getState();
    expect(estado.erroChat).toContain("vazia ou inválida");
    expect(estado.resultadoIncerto).toBe(true);
  });

  it("não faz fallback quando o stream é interrompido após progresso", async () => {
    const conv = conversa(1);
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    mocks.enviarMensagemStream.mockImplementationOnce(
      async (
        _id: number,
        _texto: string,
        _contexto: unknown,
        onEvento: (evento: unknown) => void,
      ) => {
        onEvento({ tipo: "progresso", etapa: "montando_resposta" });
      },
    );

    const ok = await assistente.enviarMensagem("Oi");

    expect(ok).toBe(false);
    expect(mocks.enviarMensagem).not.toHaveBeenCalled();
    const estado = assistenteStore.getState();
    expect(estado.erroChat).toContain("interrompida antes do final");
    expect(estado.resultadoIncerto).toBe(true);
  });

  it("marca como incerto quando o fallback normal também falha com 5xx", async () => {
    const conv = conversa(1);
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    mocks.enviarMensagemStream.mockRejectedValueOnce(new ErroApi(404, problema(404)));
    mocks.enviarMensagem.mockRejectedValueOnce(
      new ErroApi(503, problema(503, { detail: "Assistente indisponível" })),
    );

    const ok = await assistente.enviarMensagem("Oi");

    expect(ok).toBe(false);
    expect(mocks.enviarMensagem).toHaveBeenCalledTimes(1);
    const estado = assistenteStore.getState();
    expect(estado.erroChat).toBe("Assistente indisponível");
    expect(estado.resultadoIncerto).toBe(true);
  });
});

describe("assistente store — erros definitivos", () => {
  it.each([
    [401, { detail: "Sessão expirada" }, "Sessão expirada"],
    [403, { detail: "Origem bloqueada" }, "Origem bloqueada"],
    [
      429,
      { detail: "Limite mensal atingido", code: "cota-excedida" },
      "Limite mensal atingido",
    ],
  ])(
    "não faz fallback nem marca incerto em HTTP %i",
    async (status, extra, mensagemEsperada) => {
      const conv = conversa(1);
      assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
      mocks.enviarMensagemStream.mockRejectedValueOnce(
        new ErroApi(status, problema(status, extra)),
      );

      const ok = await assistente.enviarMensagem("Oi");

      expect(ok).toBe(false);
      expect(mocks.enviarMensagem).not.toHaveBeenCalled();
      const estado = assistenteStore.getState();
      expect(estado.erroChat).toBe(mensagemEsperada);
      expect(estado.resultadoIncerto).toBe(false);
    },
  );

  it("traduz evento de erro da stream sem reenviar", async () => {
    const conv = conversa(1);
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    mocks.enviarMensagemStream.mockImplementationOnce(
      async (
        _id: number,
        _texto: string,
        _contexto: unknown,
        onEvento: (evento: unknown) => void,
      ) => {
        onEvento({
          tipo: "erro",
          status: 429,
          detail: "Cota atingida",
          code: "cota-excedida",
        });
      },
    );

    const ok = await assistente.enviarMensagem("Oi");

    expect(ok).toBe(false);
    expect(mocks.enviarMensagem).not.toHaveBeenCalled();
    const estado = assistenteStore.getState();
    expect(estado.erroChat).toBe("Cota atingida");
    expect(estado.resultadoIncerto).toBe(false);
  });
});

describe("assistente store — troca de conversa durante streaming", () => {
  it("não sequestra a conversa ativa e atualiza a lista da conversa de origem", async () => {
    const conv1 = conversa(1, { titulo: "Original" });
    const conv2 = conversa(2, { titulo: "Outra" });
    assistenteStore.setState({ conversaAtiva: conv1, conversas: [conv1, conv2] });

    let liberarStream!: () => void;
    const bloqueio = new Promise<void>((resolve) => {
      liberarStream = resolve;
    });
    const turnoConv1 = turno(
      conversa(1, { atualizadoEm: "2026-12-26T11:00:00Z" }),
      { mensagemUsuarioId: 10, mensagemAssistenteId: 11, propostas: [proposta(50, 1)] },
    );
    mocks.enviarMensagemStream.mockImplementationOnce(
      async (
        _id: number,
        _texto: string,
        _contexto: unknown,
        onEvento: (evento: unknown) => void,
      ) => {
        await bloqueio;
        onEvento({ tipo: "final", turno: turnoConv1 });
      },
    );
    mocks.obterConversa.mockResolvedValueOnce({
      conversa: conv2,
      mensagens: [mensagem(20, 2, "usuario", "oi"), mensagem(21, 2, "assistente", "olá")],
      propostas: [],
    });

    const envio = assistente.enviarMensagem("Pergunta na conversa 1");
    await vi.waitFor(() => expect(mocks.enviarMensagemStream).toHaveBeenCalledTimes(1));
    await assistente.selecionarConversa(2);
    expect(assistenteStore.getState().conversaAtiva?.id).toBe(2);

    liberarStream();
    const ok = await envio;

    expect(ok).toBe(true);
    const estado = assistenteStore.getState();
    expect(estado.conversaAtiva?.id).toBe(2);
    expect(estado.mensagens.map((m) => m.id)).toEqual([20, 21]);
    expect(estado.propostas).toEqual([]);
    const origem = estado.conversas.find((c) => c.id === 1);
    expect(origem?.titulo).toBe("Original");
    expect(origem?.atualizadoEm).toBe("2026-12-26T11:00:00Z");
  });

  it("reseta ultimaPergunta ao trocar de conversa ou iniciar nova", async () => {
    const conv1 = conversa(1);
    const conv2 = conversa(2);
    assistenteStore.setState({
      conversaAtiva: conv1,
      conversas: [conv1, conv2],
      ultimaPergunta: "Pergunta anterior",
      erroChat: "Erro anterior",
      resultadoIncerto: true,
    });
    mocks.obterConversa.mockResolvedValueOnce({
      conversa: conv2,
      mensagens: [],
      propostas: [],
    });

    await assistente.selecionarConversa(2);
    expect(assistenteStore.getState().ultimaPergunta).toBeNull();
    expect(assistenteStore.getState().erroChat).toBeNull();
    expect(assistenteStore.getState().resultadoIncerto).toBe(false);

    assistenteStore.setState({
      ultimaPergunta: "Pergunta anterior",
      erroChat: "Erro anterior",
      resultadoIncerto: true,
    });
    assistente.novaConversa();
    const estado = assistenteStore.getState();
    expect(estado.ultimaPergunta).toBeNull();
    expect(estado.erroChat).toBeNull();
    expect(estado.resultadoIncerto).toBe(false);
  });

  it("não oferece retry da última pergunta após sucesso quando uma exclusão falha", async () => {
    const conv = conversa(1);
    assistenteStore.setState({ conversaAtiva: conv, conversas: [conv] });
    mocks.enviarMensagemStream.mockImplementationOnce(
      async (
        _id: number,
        _texto: string,
        _contexto: unknown,
        onEvento: (evento: unknown) => void,
      ) => {
        onEvento({ tipo: "final", turno: turno(conv) });
      },
    );
    mocks.removerConversa.mockRejectedValueOnce(
      new ErroApi(500, problema(500, { detail: "Falha ao excluir" })),
    );

    await expect(assistente.enviarMensagem("Pergunta respondida")).resolves.toBe(true);
    assistenteStore.setState({ conversas: [conv] });
    const removida = await assistente.removerConversa(1);

    expect(removida).toBe(false);
    const estado = assistenteStore.getState();
    expect(estado.erroChat).toBe("Falha ao excluir");
    expect(estado.ultimaPergunta).toBeNull();
    expect(estado.resultadoIncerto).toBe(false);
    expect(mocks.enviarMensagemStream).toHaveBeenCalledTimes(1);
    expect(mocks.enviarMensagem).not.toHaveBeenCalled();
  });
});
