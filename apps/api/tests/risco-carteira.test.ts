/**
 * Testes unitários determinísticos da Carteira de Investimentos e Motor de Risco (R1).
 */
import { relatorioRiscoSchema } from "orcamento-familiar-contracts";
import { describe, expect, it } from "vitest";
import {
  AtivoCarteira,
  ESCALA_QUANTIDADE_MICRO,
  OperacaoInvestimento,
  calcularPosicaoAtivo,
  calcularRelatorioRisco,
} from "../src/domain/index.js";
import type { PontoSerieMercado } from "../src/domain/index.js";

const AGORA = "2026-06-30T12:00:00.000Z";
const HOJE = "2026-06-30";

function gerarDiasUteis(inicio: string, quantidade: number): string[] {
  const [a, m, d] = inicio.split("-").map(Number);
  let ms = Date.UTC(a, m - 1, d);
  const dias: string[] = [];
  while (dias.length < quantidade) {
    const dt = new Date(ms);
    const dow = dt.getUTCDay();
    if (dow >= 1 && dow <= 5) {
      dias.push(
        `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`,
      );
    }
    ms += 86_400_000;
  }
  return dias;
}

function ativoBase(
  overrides: Partial<Parameters<typeof AtivoCarteira.restaurar>[0]> = {},
): AtivoCarteira {
  return AtivoCarteira.restaurar({
    id: 1,
    usuarioId: 1,
    codigo: "PETR4",
    nome: "Petrobras PN",
    classe: "acao",
    indexador: "RV",
    taxaContratadaBps: 0,
    liquidezDias: 2,
    dataVencimento: null,
    emissorNome: null,
    emissorCnpj: null,
    cobertoFgc: false,
    moeda: "BRL",
    precoAtualCentavos: 3500,
    cotacaoAtualizadaEm: AGORA,
    criadoEm: AGORA,
    atualizadoEm: AGORA,
    ...overrides,
  });
}

function opBase(
  overrides: Partial<Parameters<typeof OperacaoInvestimento.restaurar>[0]> = {},
): OperacaoInvestimento {
  return OperacaoInvestimento.restaurar({
    id: 1,
    usuarioId: 1,
    ativoId: 1,
    tipo: "compra",
    data: "2026-01-05",
    quantidadeMicro: 100 * ESCALA_QUANTIDADE_MICRO,
    precoUnitarioCentavos: 3000,
    taxasCentavos: 0,
    valorTotalCentavos: 300_000,
    criadoEm: AGORA,
    atualizadoEm: AGORA,
    ...overrides,
  });
}

describe("Carteira — Posição e Preço Médio", () => {
  it("calcula preço médio, venda parcial e proventos em ordem cronológica", () => {
    const ativo = ativoBase({ precoAtualCentavos: 4000 });
    const ops = [
      opBase({
        id: 2,
        tipo: "compra",
        data: "2026-02-01",
        quantidadeMicro: 100 * ESCALA_QUANTIDADE_MICRO,
        precoUnitarioCentavos: 4000,
        valorTotalCentavos: 400_000,
      }),
      opBase({
        id: 1,
        tipo: "compra",
        data: "2026-01-01",
        quantidadeMicro: 100 * ESCALA_QUANTIDADE_MICRO,
        precoUnitarioCentavos: 2000,
        valorTotalCentavos: 200_000,
      }),
      opBase({
        id: 3,
        tipo: "venda",
        data: "2026-03-01",
        quantidadeMicro: 50 * ESCALA_QUANTIDADE_MICRO,
        precoUnitarioCentavos: 3500,
        valorTotalCentavos: 175_000,
      }),
      opBase({
        id: 4,
        tipo: "provento",
        data: "2026-04-01",
        quantidadeMicro: 150 * ESCALA_QUANTIDADE_MICRO,
        precoUnitarioCentavos: 100,
        valorTotalCentavos: 15_000,
      }),
    ];

    const pos = calcularPosicaoAtivo(ativo, ops, {}, HOJE);
    expect(pos.quantidadeMicro).toBe(150 * ESCALA_QUANTIDADE_MICRO);
    expect(pos.precoMedioCents).toBe(3000);
    expect(pos.valorInvestidoCents).toBe(450_000);
    expect(pos.valorMercadoCents).toBe(600_000);
    expect(pos.proventosCents).toBe(15_000);
    expect(pos.rentabilidadeCents).toBe(165_000);
  });

  it("converte ativo em USD usando a série PTAX USD_BRL", () => {
    const ativo = ativoBase({
      codigo: "AAPL",
      classe: "exterior",
      indexador: "USD",
      moeda: "USD",
      precoAtualCentavos: 20_000, // US$ 200.00
    });
    const ops = [
      opBase({
        quantidadeMicro: 10 * ESCALA_QUANTIDADE_MICRO,
        precoUnitarioCentavos: 15_000,
        valorTotalCentavos: 750_000, // R$ 7.500,00 investidos
      }),
    ];
    const usdBrl: PontoSerieMercado[] = [{ data: "2026-06-29", valorNum: 5.5 }];
    const pos = calcularPosicaoAtivo(ativo, ops, { usdBrl }, HOJE);
    // 10 * 200 USD * 5.5 BRL/USD = R$ 11.000,00 = 1_100_000 cents
    expect(pos.valorMercadoCents).toBe(1_100_000);
  });

  it("capitaliza renda fixa CDI, PRE e IPCA + spread", () => {
    const cdbCdi = ativoBase({
      id: 10,
      codigo: "CDB-110",
      classe: "renda_fixa",
      indexador: "CDI",
      taxaContratadaBps: 11_000, // 110% CDI
      precoAtualCentavos: null,
    });
    const opCdi = opBase({
      ativoId: 10,
      tipo: "aporte",
      data: "2026-06-01",
      quantidadeMicro: 1 * ESCALA_QUANTIDADE_MICRO,
      precoUnitarioCentavos: 1_000_000,
      valorTotalCentavos: 1_000_000,
    });
    const cdiSerie: PontoSerieMercado[] = [
      { data: "2026-06-02", valorNum: 0.05 },
      { data: "2026-06-03", valorNum: 0.05 },
    ];
    const posCdi = calcularPosicaoAtivo(cdbCdi, [opCdi], { cdi: cdiSerie }, HOJE);
    // 1_000_000 * (1 + 0.0005 * 1.1)^2 = 1_001_100.30 -> 1_001_100
    expect(posCdi.valorMercadoCents).toBe(1_001_100);

    const pre = ativoBase({
      id: 11,
      codigo: "TESOURO-PRE",
      classe: "tesouro_direto",
      indexador: "PRE",
      taxaContratadaBps: 1200, // 12% a.a.
      precoAtualCentavos: null,
    });
    const opPre = opBase({
      ativoId: 11,
      tipo: "aporte",
      data: "2026-06-01",
      quantidadeMicro: 1 * ESCALA_QUANTIDADE_MICRO,
      precoUnitarioCentavos: 1_000_000,
      valorTotalCentavos: 1_000_000,
    });
    const posPre = calcularPosicaoAtivo(pre, [opPre], {}, "2026-06-30");
    expect(posPre.valorMercadoCents).toBeGreaterThan(1_009_000);

    const ipca = ativoBase({
      id: 12,
      codigo: "TESOURO-IPCA",
      classe: "tesouro_direto",
      indexador: "IPCA",
      taxaContratadaBps: 600, // IPCA + 6% a.a.
      precoAtualCentavos: null,
    });
    const opIpca = opBase({
      ativoId: 12,
      tipo: "aporte",
      data: "2026-06-01",
      quantidadeMicro: 1 * ESCALA_QUANTIDADE_MICRO,
      precoUnitarioCentavos: 1_000_000,
      valorTotalCentavos: 1_000_000,
    });
    const posIpca = calcularPosicaoAtivo(
      ipca,
      [opIpca],
      { ipca: [{ data: "2026-06-01", valorNum: 0.5 }] },
      "2026-06-30",
    );
    expect(posIpca.valorMercadoCents).toBeGreaterThan(1_009_000);
  });
});

describe("Motor de Risco Quantitativo", () => {
  it("calcula volatilidade via covariância com benefício de diversificação", () => {
    const dias = gerarDiasUteis("2026-01-05", 30);
    // Ativo A e Ativo B têm retornos perfeitamente opostos (+2%/-1% vs -2%/+1%)
    const serieA: PontoSerieMercado[] = [];
    const serieB: PontoSerieMercado[] = [];
    let pA = 100;
    let pB = 100;
    for (let i = 0; i < dias.length; i++) {
      if (i > 0) {
        const rA = i % 2 === 0 ? 0.02 : -0.015;
        const rB = -rA;
        pA *= 1 + rA;
        pB *= 1 + rB;
      }
      serieA.push({ data: dias[i], valorNum: pA });
      serieB.push({ data: dias[i], valorNum: pB });
    }

    const a1 = ativoBase({ id: 1, codigo: "ATVA", nome: "Ativo A" });
    const a2 = ativoBase({ id: 2, codigo: "ATVB", nome: "Ativo B" });
    const opsA = [opBase({ id: 1, ativoId: 1, valorTotalCentavos: 500_000 })];
    const opsB = [opBase({ id: 2, ativoId: 2, valorTotalCentavos: 500_000 })];

    const posA = calcularPosicaoAtivo(a1, opsA, { ativo: serieA }, dias[dias.length - 1]);
    const posB = calcularPosicaoAtivo(a2, opsB, { ativo: serieB }, dias[dias.length - 1]);
    // Forçar pesos iguais de 500_000 cada para o teste de covariância
    const posA50 = { ...posA, valorMercadoCents: 500_000 };
    const posB50 = { ...posB, valorMercadoCents: 500_000 };

    const rel = calcularRelatorioRisco({
      ativos: [a1, a2],
      posicoes: [posA50, posB50],
      seriesPorAtivoId: new Map([
        [1, serieA],
        [2, serieB],
      ]),
      seriesMacro: { cdi: [], selic: [], ipca: [], igpm: [], ibov: [], usdBrl: [] },
      janela: "6m",
      custoVidaMensalMedioCents: 500_000,
      dataReferencia: dias[dias.length - 1],
    });

    // Com correlação -1 e pesos iguais, a volatilidade da carteira é ~0%
    expect(rel.volatilidadeAnualizadaPct).toBeLessThan(0.01);
    expect(rel.beneficioDiversificacaoPct).toBeGreaterThan(99);
  });

  it("calcula VaR histórico, CVaR, Sharpe, Sortino, Max Drawdown e Beta vs IBOV", () => {
    const dias = gerarDiasUteis("2026-01-05", 30);
    const serieAtivo: PontoSerieMercado[] = [];
    const serieIbov: PontoSerieMercado[] = [];
    const serieCdi: PontoSerieMercado[] = [];

    let pAtivo = 100;
    let pIbov = 100_000;
    for (let i = 0; i < dias.length; i++) {
      if (i > 0) {
        // Queda forte nos dias 10..12 e recuperação completa depois
        const rIbov = i >= 10 && i <= 12 ? -0.03 : 0.01;
        const rAtivo = rIbov * 1.5; // Beta ~ 1.5
        pAtivo *= 1 + rAtivo;
        pIbov *= 1 + rIbov;
      }
      serieAtivo.push({ data: dias[i], valorNum: pAtivo });
      serieIbov.push({ data: dias[i], valorNum: pIbov });
      serieCdi.push({ data: dias[i], valorNum: 0.04 });
    }

    const a1 = ativoBase({ id: 1, codigo: "BOVA11", precoAtualCentavos: 10_000 });
    const pos = calcularPosicaoAtivo(
      a1,
      [opBase({ valorTotalCentavos: 1_000_000 })],
      { ativo: serieAtivo },
      dias[dias.length - 1],
    );

    const rel = calcularRelatorioRisco({
      ativos: [a1],
      posicoes: [pos],
      seriesPorAtivoId: new Map([[1, serieAtivo]]),
      seriesMacro: {
        cdi: serieCdi,
        selic: [],
        ipca: [],
        igpm: [],
        ibov: serieIbov,
        usdBrl: [],
      },
      janela: "6m",
      custoVidaMensalMedioCents: 300_000,
      dataReferencia: dias[dias.length - 1],
    });

    expect(rel.metodoVar).toBe("historico");
    expect(rel.varDiario95Cents).toBeGreaterThan(0);
    expect(rel.varDiario99Cents).toBeGreaterThanOrEqual(rel.varDiario95Cents);
    expect(rel.cvarDiario95Cents).toBeGreaterThanOrEqual(rel.varDiario95Cents);
    expect(rel.varMensal95Cents).toBeGreaterThan(rel.varDiario95Cents);
    expect(rel.sharpe).not.toBeNull();
    expect(rel.sortino).not.toBeNull();
    expect(rel.maxDrawdownPct).toBeGreaterThan(10);
    expect(rel.diasRecuperacaoMaxDrawdown).not.toBeNull();
    expect(rel.betaIbovespa).toBeCloseTo(1.5, 1);
    expect(rel.correlacaoIbovespa).toBeCloseTo(1, 2);
    expect(rel.serieComparativa.length).toBe(rel.amostraDias);
    expect(rel.serieComparativa[0].carteiraBase100).toBe(100);
  });

  it("retorna sharpe/sortino null e metodoVar insuficiente quando amostra < 10 dias", () => {
    const dias = gerarDiasUteis("2026-06-01", 5);
    const serie: PontoSerieMercado[] = dias.map((d, idx) => ({ data: d, valorNum: 100 + idx }));
    const a1 = ativoBase({ id: 1 });
    const pos = calcularPosicaoAtivo(a1, [opBase()], { ativo: serie }, dias[dias.length - 1]);

    const rel = calcularRelatorioRisco({
      ativos: [a1],
      posicoes: [pos],
      seriesPorAtivoId: new Map([[1, serie]]),
      seriesMacro: { cdi: [], selic: [], ipca: [], igpm: [], ibov: [], usdBrl: [] },
      janela: "6m",
      custoVidaMensalMedioCents: 0,
      dataReferencia: dias[dias.length - 1],
    });

    expect(rel.amostraDias).toBeLessThan(10);
    expect(rel.sharpe).toBeNull();
    expect(rel.sortino).toBeNull();
    expect(rel.metodoVar).toBe("insuficiente");
    expect(rel.reservaEmergencia.mesesCobertura).toBeNull();
  });

  it("avalia HHI, limites FGC (instituição e global), reserva de emergência e choque de juros", () => {
    const cdb1 = ativoBase({
      id: 1,
      codigo: "CDB-BANCO-A",
      classe: "renda_fixa",
      indexador: "CDI",
      liquidezDias: 0,
      cobertoFgc: true,
      emissorNome: "Banco A",
      emissorCnpj: "11111111000111",
      precoAtualCentavos: 30_000_000, // R$ 300k (> R$ 250k)
    });
    const lci2 = ativoBase({
      id: 2,
      codigo: "LCI-BANCO-B",
      classe: "renda_fixa",
      indexador: "PRE",
      taxaContratadaBps: 1200,
      liquidezDias: 360,
      dataVencimento: "2029-06-30",
      cobertoFgc: true,
      emissorNome: "Banco B",
      emissorCnpj: "22222222000122",
      precoAtualCentavos: 80_000_000, // R$ 800k -> total FGC = R$ 1.1M (> R$ 1M)
    });

    const pos1 = calcularPosicaoAtivo(
      cdb1,
      [opBase({ id: 1, ativoId: 1, quantidadeMicro: 1 * ESCALA_QUANTIDADE_MICRO, precoUnitarioCentavos: 30_000_000, valorTotalCentavos: 30_000_000 })],
      {},
      HOJE,
    );
    const pos2 = calcularPosicaoAtivo(
      lci2,
      [opBase({ id: 2, ativoId: 2, quantidadeMicro: 1 * ESCALA_QUANTIDADE_MICRO, precoUnitarioCentavos: 80_000_000, valorTotalCentavos: 80_000_000 })],
      {},
      HOJE,
    );

    const rel = calcularRelatorioRisco({
      ativos: [cdb1, lci2],
      posicoes: [pos1, pos2],
      seriesPorAtivoId: new Map(),
      seriesMacro: { cdi: [], selic: [], ipca: [], igpm: [], ibov: [], usdBrl: [] },
      janela: "12m",
      custoVidaMensalMedioCents: 1_000_000, // R$ 10k/mês -> 30 meses cobertura
      dataReferencia: HOJE,
    });

    // HHI: ~ (27.27^2 + 72.73^2) ~ 6033 -> alto
    expect(rel.nivelConcentracaoHhi).toBe("alto");
    expect(rel.topConcentrados.length).toBe(2);

    // FGC
    expect(rel.exposicaoFgc.totalCobertoCents).toBe(110_000_000);
    expect(rel.exposicaoFgc.excedeuGlobal).toBe(true);
    expect(rel.exposicaoFgc.excessoGlobalCents).toBe(10_000_000);
    expect(rel.exposicaoFgc.instituicoes.every((i) => i.excedeu)).toBe(true);

    // Reserva de emergência: R$ 300k líquidos / R$ 10k mês = 30 meses -> saudavel
    expect(rel.reservaEmergencia.totalLiquidoCents).toBe(30_000_000);
    expect(rel.reservaEmergencia.mesesCobertura).toBe(30);
    expect(rel.reservaEmergencia.status).toBe("saudavel");

    // Choque de juros (+100 bps) no LCI PRE com vencimento em 3 anos -> impacto negativo
    expect(rel.choqueJurosMais100BpsCents).toBeLessThan(0);
  });
});

describe("IGP-M dos últimos 12 meses", () => {
  function relatorioComIgpm(
    igpm: PontoSerieMercado[],
    janela: "6m" | "12m" | "24m" = "12m",
  ) {
    return calcularRelatorioRisco({
      ativos: [],
      posicoes: [],
      seriesPorAtivoId: new Map(),
      seriesMacro: { cdi: [], selic: [], ipca: [], igpm, ibov: [], usdBrl: [] },
      janela,
      custoVidaMensalMedioCents: 0,
      dataReferencia: HOJE,
    });
  }

  function gerarSerieMensal(primeiraCompetencia: string, quantidade: number): PontoSerieMercado[] {
    const [anoInicial, mesInicial] = primeiraCompetencia.split("-").map(Number);
    const serie: PontoSerieMercado[] = [];
    for (let i = 0; i < quantidade; i++) {
      const total = anoInicial! * 12 + (mesInicial! - 1) + i;
      const ano = Math.floor(total / 12);
      const mes = (total % 12) + 1;
      const competencia = `${ano}-${String(mes).padStart(2, "0")}`;
      serie.push({ data: `${competencia}-01`, valorNum: 0.5 });
    }
    return serie;
  }

  it("agrupa por competência mantendo o último valor, usa os 12 meses mais recentes e calcula o acumulado composto", () => {
    const serie: PontoSerieMercado[] = [];
    for (let i = 0; i < 14; i++) {
      const total = 2025 * 12 + i;
      const ano = Math.floor(total / 12);
      const mes = (total % 12) + 1;
      const competencia = `${ano}-${String(mes).padStart(2, "0")}`;
      serie.push({ data: `${competencia}-01`, valorNum: 0.5 });
    }
    serie.push({ data: "2026-02-25", valorNum: 1.0 });
    serie.reverse();

    const rel = relatorioComIgpm(serie);
    expect(rel.igpm.meses).toHaveLength(12);
    expect(rel.igpm.meses[0]).toEqual({ competencia: "2025-03", variacaoPct: 0.5 });
    expect(rel.igpm.meses[11]).toEqual({ competencia: "2026-02", variacaoPct: 1.0 });

    const esperado =
      ([...Array(11).fill(0.5), 1.0].reduce((fator, v) => fator * (1 + v / 100), 1) - 1) * 100;
    expect(rel.igpm.acumulado12mPct).not.toBeNull();
    expect(rel.igpm.acumulado12mPct as number).toBeCloseTo(esperado, 10);

    const parsed = relatorioRiscoSchema.parse(rel);
    expect(parsed.igpm.meses).toHaveLength(12);
    expect(parsed.igpm.acumulado12mPct).toBeCloseTo(esperado, 10);
    expect(() => relatorioRiscoSchema.parse({ ...rel, igpm: undefined })).toThrow();
  });

  it("retorna acumulado nulo quando há menos de 12 meses", () => {
    const serie: PontoSerieMercado[] = [
      { data: "2026-03-01", valorNum: 0.2 },
      { data: "2025-11-01", valorNum: 0.1 },
      { data: "2026-01-01", valorNum: 0.3 },
      { data: "2025-12-01", valorNum: 0.4 },
      { data: "2026-02-01", valorNum: 0.5 },
    ];

    const rel = relatorioComIgpm(serie);
    expect(rel.igpm.acumulado12mPct).toBeNull();
    expect(rel.igpm.meses).toEqual([
      { competencia: "2025-11", variacaoPct: 0.1 },
      { competencia: "2025-12", variacaoPct: 0.4 },
      { competencia: "2026-01", variacaoPct: 0.3 },
      { competencia: "2026-02", variacaoPct: 0.5 },
      { competencia: "2026-03", variacaoPct: 0.2 },
    ]);
  });

  it("retorna acumulado nulo quando as 12 competências têm lacuna entre meses", () => {
    const serie = gerarSerieMensal("2025-01", 11).concat(
      gerarSerieMensal("2026-01", 1),
    );

    const rel = relatorioComIgpm(serie);
    expect(rel.igpm.meses).toHaveLength(12);
    expect(rel.igpm.acumulado12mPct).toBeNull();
  });

  it("ignora pontos futuros posteriores à data de referência", () => {
    const serie = gerarSerieMensal("2025-07", 12);
    serie.push({ data: "2026-07-01", valorNum: 99 });

    const rel = relatorioComIgpm(serie);
    expect(rel.igpm.meses).toHaveLength(12);
    expect(rel.igpm.meses[0]).toEqual({ competencia: "2025-07", variacaoPct: 0.5 });
    expect(rel.igpm.meses[11]).toEqual({ competencia: "2026-06", variacaoPct: 0.5 });
    const esperado = (Math.pow(1.005, 12) - 1) * 100;
    expect(rel.igpm.acumulado12mPct as number).toBeCloseTo(esperado, 10);
  });

  it("mantém o IGP-M dos últimos 12 meses com janela de 6 meses", () => {
    const serie = gerarSerieMensal("2025-07", 12);

    const rel = relatorioComIgpm(serie, "6m");
    expect(rel.janela).toBe("6m");
    expect(rel.igpm.meses).toHaveLength(12);
    expect(rel.igpm.acumulado12mPct).not.toBeNull();
  });
});
