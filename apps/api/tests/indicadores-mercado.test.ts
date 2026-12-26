/**
 * Testes de domínio/uso de caso de indicadores de mercado:
 * consolidação mensal compartilhada com IGP-M 12m, semânticas por série
 * (variação mensal, taxa diária e nível de preço), acumulado, lacunas,
 * clamp de meses, não finitos e distinção de sem_dados.
 */
import { describe, expect, it, vi } from 'vitest';
import type {
  CarteiraRepositorio,
  Clock,
  ProvedorDadosMercado,
  SerieMercadoRepositorio,
} from '../src/application/index.js';
import { InvestimentosCasos } from '../src/application/index.js';
import type { PontoSerieMercado } from '../src/domain/index.js';
import {
  consolidarAcumuladoMensal,
  consolidarNivelPrecoMensal,
  consolidarTaxaDiariaMensal,
} from '../src/domain/index.js';

const HOJE = '2026-06-30';

function competenciaDeslocada(
  primeiraCompetencia: string,
  indice: number,
): string {
  const [anoInicial, mesInicial] = primeiraCompetencia.split('-').map(Number);
  const total = anoInicial! * 12 + (mesInicial! - 1) + indice;
  const ano = Math.floor(total / 12);
  const mes = (((total % 12) + 12) % 12) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}`;
}

function gerarSerieMensal(
  primeiraCompetencia: string,
  quantidade: number,
  variacaoPct: number,
): PontoSerieMercado[] {
  const serie: PontoSerieMercado[] = [];
  for (let i = 0; i < quantidade; i++) {
    serie.push({
      data: `${competenciaDeslocada(primeiraCompetencia, i)}-01`,
      valorNum: variacaoPct,
    });
  }
  return serie;
}

function gerarSerieDiariaMensal(
  primeiraCompetencia: string,
  quantidadeMeses: number,
  taxaDiariaPct: number,
  diasPorMes = 21,
): PontoSerieMercado[] {
  const serie: PontoSerieMercado[] = [];
  for (let i = 0; i < quantidadeMeses; i++) {
    const competencia = competenciaDeslocada(primeiraCompetencia, i);
    for (let dia = 1; dia <= diasPorMes; dia++) {
      serie.push({
        data: `${competencia}-${String(dia).padStart(2, '0')}`,
        valorNum: taxaDiariaPct,
      });
    }
  }
  return serie;
}

function gerarFechamentosMensais(
  primeiraCompetencia: string,
  valores: readonly number[],
): PontoSerieMercado[] {
  return valores.map((valorNum, i) => ({
    data: `${competenciaDeslocada(primeiraCompetencia, i)}-01`,
    valorNum,
  }));
}

function criarCasos(serie: PontoSerieMercado[]) {
  const buscarSerie = vi.fn(async () => serie);
  const series: SerieMercadoRepositorio = {
    salvarPontos: vi.fn(async () => {}),
    buscarSerie,
    buscarSeries: vi.fn(async () => new Map()),
  };
  const relogio: Clock = {
    agora: () => '2026-06-30T12:00:00.000Z',
    hoje: () => HOJE,
  };
  const casos = new InvestimentosCasos(
    {} as CarteiraRepositorio,
    series,
    {} as ProvedorDadosMercado,
    relogio,
  );
  return { casos, buscarSerie };
}

describe('Indicadores de mercado — consolidação e acumulado', () => {
  it('consolida competências mantendo o último valor e calcula acumulado composto pela janela pedida', () => {
    const serie = gerarSerieMensal('2025-07', 11, 0.5);
    serie.push({ data: '2026-06-01', valorNum: 0.5 });
    serie.push({ data: '2026-06-25', valorNum: 1.0 });
    // Série fora de ordem e ponto futuro ignorado
    serie.reverse();
    serie.push({ data: '2026-07-01', valorNum: 99 });

    const resumo = consolidarAcumuladoMensal(serie, '2026-06', 12);
    expect(resumo.meses).toHaveLength(12);
    expect(resumo.meses[0]).toEqual({
      competencia: '2025-07',
      variacaoPct: 0.5,
    });
    expect(resumo.meses[11]).toEqual({
      competencia: '2026-06',
      variacaoPct: 1.0,
    });
    const esperado =
      ([...Array(11).fill(0.5), 1.0].reduce(
        (fator, v) => fator * (1 + v / 100),
        1,
      ) -
        1) *
      100;
    expect(resumo.acumuladoPct).toBeCloseTo(esperado, 10);
  });

  it('ignora valores não finitos e trata quantidadeMeses não finita/clamp sem gerar NaN', () => {
    const serie: PontoSerieMercado[] = [
      { data: '2025-07-01', valorNum: 0.5 },
      { data: '2025-08-01', valorNum: 0.5 },
      { data: '2025-08-02', valorNum: Number.NaN },
      { data: '2025-09-01', valorNum: Number.POSITIVE_INFINITY },
      { data: '2025-09-02', valorNum: 0.5 },
    ];
    const resumo = consolidarAcumuladoMensal(serie, '2025-09', 3);
    expect(resumo.meses).toEqual([
      { competencia: '2025-07', variacaoPct: 0.5 },
      { competencia: '2025-08', variacaoPct: 0.5 },
      { competencia: '2025-09', variacaoPct: 0.5 },
    ]);
    expect(resumo.acumuladoPct).toBeCloseTo((Math.pow(1.005, 3) - 1) * 100, 10);

    const serie12 = gerarSerieMensal('2025-07', 12, 0.5);
    for (const invalido of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      const fallback = consolidarAcumuladoMensal(serie12, '2026-06', invalido);
      expect(fallback.meses).toHaveLength(12);
      expect(fallback.acumuladoPct).not.toBeNull();
      expect(Number.isFinite(fallback.acumuladoPct!)).toBe(true);
    }

    const serie24 = gerarSerieMensal('2024-07', 24, 0.5);
    const clamp24 = consolidarAcumuladoMensal(serie24, '2026-06', 30);
    expect(clamp24.meses).toHaveLength(24);
    expect(clamp24.acumuladoPct).not.toBeNull();

    const minimo1 = consolidarAcumuladoMensal(serie12, '2026-06', 0);
    expect(minimo1.meses).toHaveLength(1);
    expect(minimo1.acumuladoPct).toBeCloseTo(0.5, 10);
  });

  it('retorna estado ok com acumulado composto do IGP_M 12m sincronizado', async () => {
    const serie = gerarSerieMensal('2025-07', 12, 0.5);
    serie.push({ data: '2026-06-25', valorNum: 1.0 });
    const { casos, buscarSerie } = criarCasos(serie);

    const resultado = await casos.consultarIndicadoresMercado('IGP_M', 12);
    expect(buscarSerie).toHaveBeenCalledWith('IGP_M', '2024-06-30', HOJE);
    expect(resultado.estado).toBe('ok');
    if (resultado.estado !== 'ok') return;
    expect(resultado.codigo).toBe('IGP_M');
    expect(resultado.competenciaReferencia).toBe('2026-06');
    expect(resultado.meses).toHaveLength(12);
    expect(resultado.meses[0]).toEqual({
      competencia: '2025-07',
      variacaoPct: 0.5,
    });
    expect(resultado.meses[11]).toEqual({
      competencia: '2026-06',
      variacaoPct: 1.0,
    });
    const esperado =
      ([...Array(11).fill(0.5), 1.0].reduce(
        (fator, v) => fator * (1 + v / 100),
        1,
      ) -
        1) *
      100;
    expect(resultado.acumuladoPct).toBeCloseTo(esperado, 10);
    expect(resultado.serieCompleta).toBe(true);
    expect(resultado.semanticaSerie).toBe('variacao_mensal');
    expect(resultado.nivelInicial).toBeNull();
    expect(resultado.nivelFinal).toBeNull();
  });

  it('compõe CDI/SELIC como taxa diária percentual e não como variação mensal direta', async () => {
    const serie = gerarSerieDiariaMensal('2025-07', 12, 0.055, 21);
    const { casos } = criarCasos(serie);

    const resultado = await casos.consultarIndicadoresMercado('CDI', 12);
    expect(resultado.estado).toBe('ok');
    if (resultado.estado !== 'ok') return;
    expect(resultado.semanticaSerie).toBe('taxa_diaria');
    expect(resultado.nivelInicial).toBeNull();
    expect(resultado.nivelFinal).toBeNull();
    expect(resultado.meses).toHaveLength(12);
    const fatorDiario = 1 + 0.055 / 100;
    const mensalEsperado = (Math.pow(fatorDiario, 21) - 1) * 100;
    const anualEsperado = (Math.pow(fatorDiario, 21 * 12) - 1) * 100;
    expect(resultado.meses[0]!.variacaoPct).toBeCloseTo(mensalEsperado, 8);
    expect(resultado.meses[11]!.variacaoPct).toBeCloseTo(mensalEsperado, 8);
    expect(resultado.acumuladoPct).toBeCloseTo(anualEsperado, 8);
    expect(resultado.acumuladoPct!).toBeGreaterThan(10);
    expect(resultado.acumuladoPct!).not.toBeCloseTo(0.66, 1);
    expect(resultado.serieCompleta).toBe(true);

    const selic = await casos.consultarIndicadoresMercado('SELIC', 12);
    expect(selic.estado).toBe('ok');
    if (selic.estado !== 'ok') return;
    expect(selic.semanticaSerie).toBe('taxa_diaria');
    expect(selic.acumuladoPct).toBeCloseTo(anualEsperado, 8);
  });

  it('compõe taxa diária ignorando fatores inválidos e valores não finitos', () => {
    const serie: PontoSerieMercado[] = [
      { data: '2025-07-01', valorNum: 0.055 },
      { data: '2025-07-02', valorNum: 0.055 },
      { data: '2025-07-03', valorNum: -100 },
      { data: '2025-07-04', valorNum: -150 },
      { data: '2025-07-05', valorNum: Number.NaN },
      { data: '2025-07-06', valorNum: Number.POSITIVE_INFINITY },
    ];
    const resumo = consolidarTaxaDiariaMensal(serie, '2025-07', 1);
    expect(resumo.meses).toHaveLength(1);
    const fatorDiario = 1 + 0.055 / 100;
    const esperado = (Math.pow(fatorDiario, 2) - 1) * 100;
    expect(resumo.meses[0]!.variacaoPct).toBeCloseTo(esperado, 10);
    expect(resumo.acumuladoPct).toBeCloseTo(esperado, 10);
  });

  it('calcula IBOV por níveis de preço convertidos em variação mensal percentual', async () => {
    const fechamentos = gerarFechamentosMensais(
      '2025-06',
      Array.from({ length: 13 }, (_, i) => 120_000 + i * 1_000),
    );
    const { casos, buscarSerie } = criarCasos(fechamentos);

    const resultado = await casos.consultarIndicadoresMercado('IBOV', 12);
    expect(buscarSerie).toHaveBeenCalledWith('IBOV', '2025-05-30', HOJE);
    expect(resultado.estado).toBe('ok');
    if (resultado.estado !== 'ok') return;
    expect(resultado.semanticaSerie).toBe('nivel_preco');
    expect(resultado.meses).toHaveLength(12);
    expect(resultado.meses[0]!.competencia).toBe('2025-07');
    expect(resultado.meses[11]!.competencia).toBe('2026-06');
    expect(resultado.nivelInicial).toBe(120_000);
    expect(resultado.nivelFinal).toBe(132_000);
    expect(resultado.acumuladoPct).toBeCloseTo(10, 10);
    expect(resultado.acumuladoPct!).toBeLessThan(100);
    expect(resultado.serieCompleta).toBe(true);
  });

  it('calcula USD_BRL por níveis de preço (5,0 → 5,4) sem compor nível como percentual', async () => {
    const valores = Array.from({ length: 13 }, (_, i) =>
      i === 12 ? 5.4 : 5.0,
    );
    const { casos } = criarCasos(gerarFechamentosMensais('2025-06', valores));

    const resultado = await casos.consultarIndicadoresMercado('USD_BRL', 12);
    expect(resultado.estado).toBe('ok');
    if (resultado.estado !== 'ok') return;
    expect(resultado.semanticaSerie).toBe('nivel_preco');
    expect(resultado.nivelInicial).toBe(5.0);
    expect(resultado.nivelFinal).toBe(5.4);
    expect(resultado.acumuladoPct).toBeCloseTo(8, 10);
    expect(resultado.meses).toHaveLength(12);
    expect(resultado.serieCompleta).toBe(true);
  });

  it('calcula nível de preço ignorando fechamentos inválidos e usando o último fechamento do mês', () => {
    const serie: PontoSerieMercado[] = [
      { data: '2025-06-01', valorNum: 120_000 },
      { data: '2025-06-30', valorNum: 120_000 },
      { data: '2025-07-01', valorNum: 0 },
      { data: '2025-07-15', valorNum: Number.NaN },
      { data: '2025-07-16', valorNum: -5 },
      { data: '2025-07-31', valorNum: 132_000 },
    ];
    const resumo = consolidarNivelPrecoMensal(serie, '2025-07', 1);
    expect(resumo.meses).toHaveLength(1);
    expect(resumo.meses[0]!.competencia).toBe('2025-07');
    expect(resumo.meses[0]!.variacaoPct).toBeCloseTo(10, 10);
    expect(resumo.nivelInicial).toBe(120_000);
    expect(resumo.nivelFinal).toBe(132_000);
    expect(resumo.acumuladoPct).toBeCloseTo(10, 10);
  });

  it('retorna acumulado nulo quando faltam meses para a janela solicitada, mas mantém os meses disponíveis', async () => {
    const { casos } = criarCasos(gerarSerieMensal('2026-02', 5, 0.5));
    const resultado = await casos.consultarIndicadoresMercado('IPCA', 12);
    expect(resultado.estado).toBe('ok');
    if (resultado.estado !== 'ok') return;
    expect(resultado.meses).toHaveLength(5);
    expect(resultado.acumuladoPct).toBeNull();
    expect(resultado.serieCompleta).toBe(false);
    expect(resultado.semanticaSerie).toBe('variacao_mensal');
  });

  it('marca sérieCompleta=false e acumuladoPct=null quando há lacuna entre competências', async () => {
    const serieIpca = gerarSerieMensal('2025-07', 12, 0.5).filter(
      (ponto) => ponto.data.slice(0, 7) !== '2026-01',
    );
    const ipca = await criarCasos(serieIpca).casos.consultarIndicadoresMercado(
      'IPCA',
      12,
    );
    expect(ipca.estado).toBe('ok');
    if (ipca.estado !== 'ok') return;
    expect(ipca.meses).toHaveLength(11);
    expect(ipca.acumuladoPct).toBeNull();
    expect(ipca.serieCompleta).toBe(false);

    const fechamentos = gerarFechamentosMensais(
      '2025-06',
      Array.from({ length: 13 }, (_, i) => 120_000 + i * 1_000),
    ).filter((ponto) => ponto.data.slice(0, 7) !== '2025-12');
    const ibov = await criarCasos(
      fechamentos,
    ).casos.consultarIndicadoresMercado('IBOV', 12);
    expect(ibov.estado).toBe('ok');
    if (ibov.estado !== 'ok') return;
    expect(ibov.meses).toHaveLength(10);
    expect(ibov.acumuladoPct).toBeNull();
    expect(ibov.serieCompleta).toBe(false);
    expect(ibov.nivelInicial).toBeNull();
    expect(ibov.nivelFinal).toBeNull();
  });

  it('aplica clamp seguro de mesesSolicitados (0, >24 e não finito/default)', async () => {
    const casosClamp: Array<[number, number]> = [
      [0, 1],
      [-5, 1],
      [30, 24],
      [Number.NaN, 12],
      [Number.POSITIVE_INFINITY, 12],
    ];
    for (const [entrada, esperado] of casosClamp) {
      const { casos } = criarCasos([]);
      const resultado = await casos.consultarIndicadoresMercado(
        'IPCA',
        entrada,
      );
      expect(resultado.estado).toBe('sem_dados');
      if (resultado.estado !== 'sem_dados') continue;
      expect(resultado.mesesSolicitados).toBe(esperado);
    }
  });

  it('retorna estado sem_dados com aviso claro de série não sincronizada quando não há dados', async () => {
    const { casos } = criarCasos([]);
    const resultado = await casos.consultarIndicadoresMercado('CDI', 6);
    expect(resultado.estado).toBe('sem_dados');
    if (resultado.estado !== 'sem_dados') return;
    expect(resultado.codigo).toBe('CDI');
    expect(resultado.mesesSolicitados).toBe(6);
    expect(resultado.mensagem).toContain('CDI');
    expect(resultado.mensagem.toLowerCase()).toContain('sincronizada');
    expect(resultado.mensagem).not.toMatch(/n[ãa]o (tenho|tem) acesso/i);
  });

  it('distingue série não sincronizada de série sincronizada sem pontos na janela solicitada', async () => {
    const vazia = await criarCasos([]).casos.consultarIndicadoresMercado(
      'IPCA',
      12,
    );
    expect(vazia.estado).toBe('sem_dados');
    if (vazia.estado !== 'sem_dados') return;
    expect(vazia.mensagem.toLowerCase()).toContain('não foi sincronizada');

    const futura = await criarCasos([
      { data: '2026-07-01', valorNum: 0.5 },
    ]).casos.consultarIndicadoresMercado('IPCA', 12);
    expect(futura.estado).toBe('sem_dados');
    if (futura.estado !== 'sem_dados') return;
    expect(futura.mensagem.toLowerCase()).toContain('está sincronizada');
    expect(futura.mensagem.toLowerCase()).toContain('janela');
    expect(futura.mensagem).not.toBe(vazia.mensagem);
  });
});
