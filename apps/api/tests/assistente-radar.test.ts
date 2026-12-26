import { describe, expect, it, vi } from 'vitest';
import { carregarConfigProvedorLLM } from '../src/adapters/http/provedor-llm-config.js';
import { ValidadorToolZod } from '../src/adapters/http/validador-tool.js';
import { AssistenteCasos } from '../src/application/index.js';
import type {
  AssistenteRepositorio,
  CartoesCasos,
  CategoriasCasos,
  Clock,
  ContasCasos,
  ExecutorTransacional,
  InvestimentosCasos,
  LancamentosCasos,
  ProvedorLLM,
  RadarFinanceiro,
  RadarRepositorio,
  RelatoriosCasos,
} from '../src/application/index.js';

describe('Assistente — Radar determinístico e Config multi-provider', () => {
  it('consulta o radar sem chamar ProvedorLLM mesmo com AI_ENABLED=false', async () => {
    const radarEsperado: RadarFinanceiro = {
      referenciaData: '2026-12-06',
      referenciaCompetencia: '2026-12',
      atrasados: [
        {
          id: 10,
          tipo: 'saida',
          descricao: 'Energia elétrica',
          valorCents: 24500,
          dataEfetiva: '2026-12-01',
          contaId: 1,
          contaNome: 'Conta Principal',
          categoriaId: 2,
          categoriaNome: 'Moradia',
        },
      ],
      vencendoEm7Dias: [],
      faturasFechadasNaoPagas: [],
      importacoesFaltantes: [
        {
          origemTipo: 'cartao',
          origemId: 3,
          origemNome: 'Cartão Família',
          competencia: '2026-12',
        },
      ],
    };

    const radarRepo: RadarRepositorio = {
      consultar: vi.fn(async () => radarEsperado),
    };
    const provedorLlm: ProvedorLLM = {
      gerarResposta: vi.fn(),
    };
    const relogio: Clock = {
      agora: () => '2026-12-06T12:00:00.000Z',
      hoje: () => '2026-12-06',
    };

    const casos = new AssistenteCasos(
      radarRepo,
      {} as AssistenteRepositorio,
      { executar: async (fn) => fn() } as ExecutorTransacional,
      provedorLlm,
      new ValidadorToolZod(),
      relogio,
      {} as RelatoriosCasos,
      {} as LancamentosCasos,
      {} as ContasCasos,
      {} as CartoesCasos,
      {} as CategoriasCasos,
      {} as InvestimentosCasos,
      { aiEnabled: false, monthlyBudgetCents: 3000 },
    );

    const resultado = await casos.radar({ usuarioId: 42 });

    expect(resultado).toEqual(radarEsperado);
    expect(radarRepo.consultar).toHaveBeenCalledWith(42, '2026-12-06');
    expect(provedorLlm.gerarResposta).not.toHaveBeenCalled();
  });

  it('carrega presets multi-provider e sobrescritas do ambiente', () => {
    const gemini = carregarConfigProvedorLLM({});
    expect(gemini.enabled).toBe(false);
    expect(gemini.provider).toBe('gemini');
    expect(gemini.baseUrl).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai',
    );
    expect(gemini.model).toBe('gemini-3.8-flash');
    expect(gemini.monthlyBudgetCents).toBe(3000);

    const router = carregarConfigProvedorLLM({
      AI_ENABLED: 'true',
      AI_PROVIDER: '9router',
      AI_MODEL: 'custom-model',
      AI_EXTRA_HEADERS: '{"X-Test":"1"}',
      APP_ORIGINS: 'http://localhost:5173, https://app.exemplo.com',
    });
    expect(router.enabled).toBe(true);
    expect(router.baseUrl).toBe('http://127.0.0.1:20128/v1');
    expect(router.model).toBe('custom-model');
    expect(router.extraHeaders).toEqual({ 'X-Test': '1' });
    expect(router.appOrigins).toEqual([
      'http://localhost:5173',
      'https://app.exemplo.com',
    ]);

    expect(() =>
      carregarConfigProvedorLLM({
        AI_ENABLED: 'true',
        AI_PROVIDER: 'custom',
      }),
    ).toThrow(/AI_PROVIDER_BASE_URL/);
  });
});
