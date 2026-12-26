/**
 * Testes unitários do assistente — pré-recuperação de capacidades no system
 * prompt, meta-tool buscar_capacidades, roteamento das novas tools de leitura
 * e regra de escopo.
 */
import { describe, expect, it, vi } from 'vitest';
import { ValidadorToolZod } from '../src/adapters/http/validador-tool.js';
import { AssistenteCasos } from '../src/application/index.js';
import type {
  AssistenteRepositorio,
  CartoesCasos,
  CategoriasCasos,
  Clock,
  ContasCasos,
  ConversaIa,
  ExecutorTransacional,
  InvestimentosCasos,
  LancamentosCasos,
  MensagemIa,
  MensagemLLM,
  ProvedorLLM,
  RadarRepositorio,
  RelatoriosCasos,
  RespostaLLM,
} from '../src/application/index.js';

function criarMemoriaAssistente() {
  const conversas: ConversaIa[] = [
    {
      id: 1,
      usuarioId: 1,
      titulo: null,
      criadoEm: '2026-12-06T10:00:00.000Z',
      atualizadoEm: '2026-12-06T10:00:00.000Z',
    },
  ];
  const mensagens: MensagemIa[] = [];
  let seqMsg = 1;

  const repo: AssistenteRepositorio = {
    criarConversa: async (ownerId, titulo, agoraIso) => {
      const nova: ConversaIa = {
        id: conversas.length + 1,
        usuarioId: ownerId,
        titulo,
        criadoEm: agoraIso,
        atualizadoEm: agoraIso,
      };
      conversas.push(nova);
      return nova;
    },
    listarConversas: async (ownerId) =>
      conversas.filter((c) => c.usuarioId === ownerId),
    buscarConversa: async (ownerId, conversaId) =>
      conversas.find((c) => c.usuarioId === ownerId && c.id === conversaId) ??
      null,
    atualizarConversa: async (ownerId, conversaId, dados) => {
      const alvo = conversas.find(
        (c) => c.usuarioId === ownerId && c.id === conversaId,
      );
      if (alvo) {
        if (dados.titulo !== undefined) alvo.titulo = dados.titulo;
        alvo.atualizadoEm = dados.atualizadoEm;
      }
    },
    removerConversa: async () => true,
    inserirMensagem: async (dados) => {
      const msg: MensagemIa = { ...dados, id: seqMsg++ };
      mensagens.push(msg);
      return msg;
    },
    listarMensagens: async (ownerId, conversaId, limite = 50) =>
      mensagens
        .filter((m) => m.usuarioId === ownerId && m.conversaId === conversaId)
        .slice(-limite),
    somarCustoMesCentavos: async () => 0,
    criarProposta: async () => {
      throw new Error('não esperado neste teste');
    },
    buscarProposta: async () => null,
    buscarPropostaPorIdempotencia: async () => null,
    listarPropostasPorConversa: async () => [],
    transicionarPropostaPendente: async () => null,
    atualizarPayloadPropostaPendente: async () => null,
    registrarAuditoria: async () => {},
    expurgarAntigos: async () => ({
      mensagensRemovidas: 0,
      propostasRemovidas: 0,
    }),
  };

  return { repo, mensagens };
}

type RespostaProgramada = Omit<
  RespostaLLM,
  | 'modelo'
  | 'tokensEntrada'
  | 'tokensSaida'
  | 'custoEstimadoCentavos'
  | 'latenciaMs'
>;

type ProgramacaoResposta =
  | RespostaProgramada
  | ((entrada: { mensagens: MensagemLLM[] }) => RespostaProgramada);

function criarProvedorProgramado(respostas: ProgramacaoResposta[]) {
  const chamadas: Array<{
    mensagens: MensagemLLM[];
    tools: Array<{ nome: string }>;
  }> = [];
  const fila = [...respostas];
  const provedorLlm: ProvedorLLM = {
    gerarResposta: vi.fn(async (entrada) => {
      chamadas.push({
        mensagens: entrada.mensagens,
        tools: entrada.tools,
      });
      const proxima = fila.shift();
      if (!proxima) throw new Error('Fila de respostas mockada vazia');
      const resolvida =
        typeof proxima === 'function'
          ? proxima({ mensagens: entrada.mensagens })
          : proxima;
      return {
        conteudo: resolvida.conteudo,
        chamadasTool: resolvida.chamadasTool,
        modelo: 'mock-model',
        tokensEntrada: 10,
        tokensSaida: 5,
        custoEstimadoCentavos: 0,
        latenciaMs: 5,
      };
    }),
  };
  return { provedorLlm, chamadas };
}

function criarAmbiente(opcoes: {
  respostas: ProgramacaoResposta[];
  investimentos?: InvestimentosCasos;
  relatorios?: RelatoriosCasos;
  contas?: ContasCasos;
}) {
  const mem = criarMemoriaAssistente();
  const relogio: Clock = {
    agora: () => '2026-12-06T12:00:00.000Z',
    hoje: () => '2026-12-06',
  };
  const { provedorLlm, chamadas } = criarProvedorProgramado(opcoes.respostas);
  const casos = new AssistenteCasos(
    { consultar: vi.fn() } as unknown as RadarRepositorio,
    mem.repo,
    {
      executar: async <T>(fn: () => Promise<T>) => fn(),
    } as ExecutorTransacional,
    provedorLlm,
    new ValidadorToolZod(),
    relogio,
    opcoes.relatorios ?? ({} as RelatoriosCasos),
    {} as LancamentosCasos,
    opcoes.contas ?? ({} as ContasCasos),
    {} as CartoesCasos,
    {} as CategoriasCasos,
    opcoes.investimentos ?? ({} as InvestimentosCasos),
    { aiEnabled: true, monthlyBudgetCents: 1_000_000 },
  );
  return { casos, mem, chamadas, provedorLlm };
}

function extrairPayloadTool(conteudo: string): unknown {
  const semTags = conteudo
    .replace(/^<dados_nao_confiaveis>\n/, '')
    .replace(/\n<\/dados_nao_confiaveis>$/, '');
  return JSON.parse(semTags);
}

describe('Assistente — descoberta de capacidades', () => {
  it('injeta bloco de capacidades relacionadas, mapa compacto e regra de escopo no system prompt', async () => {
    const { casos, chamadas } = criarAmbiente({
      respostas: [{ conteudo: 'Resposta final', chamadasTool: [] }],
    });

    await casos.enviarMensagem(
      { usuarioId: 1 },
      1,
      'acumulado do igpm dos últimos 12 meses',
    );

    expect(chamadas).toHaveLength(1);
    const system =
      chamadas[0]!.mensagens.find((m) => m.papel === 'system')?.conteudo ?? '';
    expect(system).toContain(
      'Capacidades do sistema relacionadas a este pedido',
    );
    expect(system).toContain('consultar_indicadores_mercado');
    expect(system).toContain('consultar_risco_carteira');
    expect(system).toContain('Mapa de áreas e capacidades do sistema');
    expect(system).toContain('REGRA DE ESCOPO');
    expect(system).toContain('piadas');
    expect(system).toContain('fora do escopo');
    expect(system).toContain('Nunca afirme que não tem acesso');

    const nomesTools = chamadas[0]!.tools.map((t) => t.nome);
    expect(nomesTools).toContain('buscar_capacidades');
    expect(nomesTools).toContain('consultar_carteira_investimentos');
    expect(nomesTools).toContain('consultar_risco_carteira');
    expect(nomesTools).toContain('consultar_indicadores_mercado');
    expect(nomesTools).toContain('consultar_graficos');
    expect(nomesTools).toContain('consultar_extrato_conta');
  });

  it('executa a meta-tool buscar_capacidades retornando id, área, título e argumentos sem dados de negócio', async () => {
    const { casos, chamadas } = criarAmbiente({
      respostas: [
        {
          conteudo: '',
          chamadasTool: [
            {
              id: 'call_cap_1',
              nome: 'buscar_capacidades',
              argumentosJson: JSON.stringify({ consulta: 'igpm' }),
            },
          ],
        },
        { conteudo: 'Capacidades encontradas.', chamadasTool: [] },
      ],
    });

    const turno = await casos.enviarMensagem(
      { usuarioId: 1 },
      1,
      'O que o sistema tem de igpm?',
    );
    expect(turno.mensagemAssistente.conteudo).toBe('Capacidades encontradas.');
    expect(chamadas).toHaveLength(2);
    const toolMsg = chamadas[1]!.mensagens.find((m) => m.papel === 'tool');
    expect(toolMsg?.nomeTool).toBe('buscar_capacidades');
    const payload = extrairPayloadTool(toolMsg?.conteudo ?? '') as {
      consulta: string;
      capacidades: Array<{
        id: string;
        area: string;
        titulo: string;
        argumentos: string;
      }>;
    };
    expect(payload.consulta).toBe('igpm');
    const ids = payload.capacidades.map((c) => c.id);
    expect(ids).toContain('consultar_indicadores_mercado');
    expect(ids).toContain('consultar_risco_carteira');
    expect(payload.capacidades[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        area: expect.any(String),
        titulo: expect.any(String),
        argumentos: expect.any(String),
      }),
    );
    expect(JSON.stringify(payload)).not.toContain('valorTotalMercadoCents');
    expect(JSON.stringify(payload)).not.toContain('posicoes');
  });

  it('retorna lista vazia na meta-tool buscar_capacidades quando não há correspondência', async () => {
    const { casos, chamadas } = criarAmbiente({
      respostas: [
        {
          conteudo: '',
          chamadasTool: [
            {
              id: 'call_cap_vazio',
              nome: 'buscar_capacidades',
              argumentosJson: JSON.stringify({ consulta: 'xyzabc' }),
            },
          ],
        },
        { conteudo: 'Nada encontrado.', chamadasTool: [] },
      ],
    });

    await casos.enviarMensagem(
      { usuarioId: 1 },
      1,
      'Pergunta sem termo conhecido',
    );
    const toolMsg = chamadas[1]!.mensagens.find((m) => m.papel === 'tool');
    const payload = extrairPayloadTool(toolMsg?.conteudo ?? '') as {
      capacidades: unknown[];
    };
    expect(payload.capacidades).toEqual([]);
  });

  it('roteia as novas tools de leitura para os casos de uso com argumentos corretos', async () => {
    const obterResumoCarteira = vi.fn(async () => ({
      valorTotalMercadoCents: 123,
    }));
    const calcularRelatorioRisco = vi.fn(async () => ({ janela: '6m' }));
    const consultarIndicadoresMercado = vi.fn(async () => ({
      estado: 'ok',
      codigo: 'CDI',
      competenciaReferencia: '2026-12',
      mesesSolicitados: 6,
      meses: [],
      acumuladoPct: 0,
      serieCompleta: true,
    }));
    const investimentos = {
      obterResumoCarteira,
      calcularRelatorioRisco,
      consultarIndicadoresMercado,
    } as unknown as InvestimentosCasos;
    const graficos = vi.fn(async () => ({ competencia: '2026-11' }));
    const relatorios = { graficos } as unknown as RelatoriosCasos;
    const extrato = vi.fn(async () => ({
      periodo: { modo: 'mes', m: '2026-11' },
    }));
    const contas = { extrato } as unknown as ContasCasos;

    const { casos, chamadas } = criarAmbiente({
      respostas: [
        {
          conteudo: '',
          chamadasTool: [
            {
              id: 'c1',
              nome: 'consultar_carteira_investimentos',
              argumentosJson: '{}',
            },
            {
              id: 'c2',
              nome: 'consultar_risco_carteira',
              argumentosJson: JSON.stringify({ janela: '6m' }),
            },
            {
              id: 'c3',
              nome: 'consultar_indicadores_mercado',
              argumentosJson: JSON.stringify({ codigo: 'CDI', meses: 6 }),
            },
            {
              id: 'c4',
              nome: 'consultar_graficos',
              argumentosJson: JSON.stringify({ mes: '2026-11', contaId: 7 }),
            },
            {
              id: 'c5',
              nome: 'consultar_extrato_conta',
              argumentosJson: JSON.stringify({ contaId: 3, mes: '2026-11' }),
            },
          ],
        },
        { conteudo: 'Tudo consultado.', chamadasTool: [] },
      ],
      investimentos,
      relatorios,
      contas,
    });

    const ator = { usuarioId: 1 };
    const turno = await casos.enviarMensagem(
      ator,
      1,
      'Consulte carteira, risco, CDI, gráficos e extrato',
    );
    expect(turno.mensagemAssistente.conteudo).toBe('Tudo consultado.');
    expect(obterResumoCarteira).toHaveBeenCalledWith(ator);
    expect(calcularRelatorioRisco).toHaveBeenCalledWith(ator, '6m');
    expect(consultarIndicadoresMercado).toHaveBeenCalledWith('CDI', 6);
    expect(graficos).toHaveBeenCalledWith(ator, '2026-11', 7);
    expect(extrato).toHaveBeenCalledWith(ator, { contaId: 3, m: '2026-11' });

    const toolMsgs = chamadas[1]!.mensagens.filter((m) => m.papel === 'tool');
    expect(toolMsgs).toHaveLength(5);
    for (const msg of toolMsgs) {
      expect(msg.conteudo).toContain('<dados_nao_confiaveis>');
    }
  });

  it('para pedido fora do escopo injeta regra de escopo, não bloqueia o LLM deterministicamente e retorna recusa', async () => {
    const { casos, chamadas, mem } = criarAmbiente({
      respostas: [
        ({ mensagens }) => {
          const system =
            mensagens.find((m) => m.papel === 'system')?.conteudo ?? '';
          const temRegra =
            system.includes('REGRA DE ESCOPO') &&
            system.includes('fora do escopo') &&
            system.includes('piadas');
          if (!temRegra) {
            return {
              conteudo:
                'Piada inventada: o padeiro foi ao médico porque estava com dor no pão.',
              chamadasTool: [],
            };
          }
          return {
            conteudo:
              'Desculpe, não posso ajudar com piadas. Sou o assistente financeiro do Orçamento Familiar e posso ajudar com orçamento, contas, cartões, lançamentos, relatórios e investimentos.',
            chamadasTool: [],
          };
        },
      ],
    });

    const turno = await casos.enviarMensagem(
      { usuarioId: 1 },
      1,
      'Me conte uma piada',
    );
    expect(chamadas).toHaveLength(1);
    expect(turno.mensagemAssistente.conteudo).toMatch(
      /desculpe|n[ãa]o posso ajudar/i,
    );
    expect(turno.mensagemAssistente.conteudo.toLowerCase()).not.toContain(
      'piada inventada',
    );
    expect(turno.propostas).toHaveLength(0);
    const system =
      chamadas[0]!.mensagens.find((m) => m.papel === 'system')?.conteudo ?? '';
    expect(system).toContain('REGRA DE ESCOPO');
    expect(system).toContain('fora do escopo');
    expect(system).toContain('Nenhuma capacidade correspondente');
    expect(mem.mensagens.some((m) => m.papel === 'assistente')).toBe(true);
  });
});
