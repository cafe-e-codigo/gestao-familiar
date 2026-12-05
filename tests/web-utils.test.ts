import { describe, expect, it } from "vitest";
import { sanitizarRedirect } from "../web/src/app/redirect";
import { useDate } from "../web/src/composables/useDate";
import {
  extrairCentavosDeDigitos,
  formatarMascaraBRL,
  useMoney,
} from "../web/src/composables/useMoney";
import {
  projetarParcelasFuturas,
  resumirParcelamentoFatura,
  somarMesesCompetencia,
} from "../web/src/composables/useParcelasCartao";
import { competenciaVigenteCartao } from "../web/src/composables/useCicloCartao";
import {
  aplicarPorcentagem,
  calcularOperacao,
  formatarMoedaCopia,
  formatarVisorBr,
} from "../web/src/composables/useCalculadoraMotor";
import {
  calcularSaldoAtualParaSaldoInicial,
  calcularSaldoInicialParaSaldoAtual,
  formatarCentavosParaInput,
} from "../web/src/composables/useSaldoConta";

describe("web/useMoney — paraCentavos", () => {
  const { paraCentavos } = useMoney();

  it("aceita formatos pt-BR válidos em centavos positivos", () => {
    expect(paraCentavos("486,32")).toBe(48632);
    expect(paraCentavos("1.234,56")).toBe(123456);
    expect(paraCentavos("486,3")).toBe(48630);
    expect(paraCentavos("486")).toBe(48600);
    expect(paraCentavos("R$ 100,00")).toBe(10000);
  });

  it("rejeita letras, ponto decimal ambíguo e zero por padrão", () => {
    expect(paraCentavos("12.34")).toBeNull();
    expect(paraCentavos("123abc,45")).toBeNull();
    expect(paraCentavos("0,00")).toBeNull();
    expect(paraCentavos("-50,00")).toBeNull();
  });

  it("aceita zero e negativo quando explicitamente permitido (saldo inicial de conta)", () => {
    expect(paraCentavos("0,00", { permitirZero: true, permitirNegativo: true })).toBe(0);
    expect(paraCentavos("-500,25", { permitirZero: true, permitirNegativo: true })).toBe(-50025);
  });
});

describe("web/useDate", () => {
  const { formatarBR, formatarCompetenciaBR } = useDate();

  it("formata datas e competências sem deslocamento de fuso", () => {
    expect(formatarBR("2026-08-28")).toBe("28/08/2026");
    expect(formatarCompetenciaBR("2026-08")).toBe("08/2026");
    expect(formatarCompetenciaBR("2026-08-01")).toBe("08/2026");
  });
});

describe("web/sanitizarRedirect", () => {
  it("aceita apenas rotas internas relativas", () => {
    expect(sanitizarRedirect("/lancamentos?m=2026-08")).toBe("/lancamentos?m=2026-08");
    expect(sanitizarRedirect("//evil.com")).toBe("/visao-geral");
    expect(sanitizarRedirect("/\\evil.com")).toBe("/visao-geral");
    expect(sanitizarRedirect("https://evil.com")).toBe("/visao-geral");
    expect(sanitizarRedirect(undefined)).toBe("/visao-geral");
  });
});

describe("web/useParcelasCartao", () => {
  it("soma meses de competência corretamente na virada de ano", () => {
    expect(somarMesesCompetencia("2026-11", 2)).toBe("2027-01");
    expect(somarMesesCompetencia("2026-12", 1)).toBe("2027-01");
    expect(somarMesesCompetencia("2026-01", 12)).toBe("2027-01");
  });

  it("resume itens à vista vs parcelados na fatura", () => {
    const resumo = resumirParcelamentoFatura([
      { id: 1, descricao: "Mercado", valorCents: 12000, parcelaAtual: null, parcelaTotal: null },
      { id: 2, descricao: "Notebook", valorCents: 35000, parcelaAtual: 1, parcelaTotal: 4 },
      { id: 3, descricao: "Monitor", valorCents: 15000, parcelaAtual: 10, parcelaTotal: 10 },
    ]);
    expect(resumo).toEqual({
      qtdParcelados: 2,
      totalParceladosCents: 50000,
      qtdAVista: 1,
      totalAVistaCents: 12000,
    });
  });

  it("projeta apenas parcelas futuras restantes sem incluir última parcela ou itens à vista", () => {
    const projecao = projetarParcelasFuturas("2026-11", [
      { id: 1, descricao: "Mercado", valorCents: 12000, parcelaAtual: null, parcelaTotal: null },
      { id: 2, descricao: "Notebook", valorCents: 35000, parcelaAtual: 1, parcelaTotal: 4 },
      { id: 3, descricao: "Monitor", valorCents: 15000, parcelaAtual: 10, parcelaTotal: 10 },
    ]);

    expect(projecao).toHaveLength(3);
    expect(projecao.map((p) => p.competencia)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(projecao[0]).toMatchObject({
      competencia: "2026-12",
      totalCents: 35000,
      qtdParcelas: 1,
      itens: [{ id: 2, descricao: "Notebook", valorCents: 35000, parcelaFutura: 2, parcelaTotal: 4 }],
    });
    expect(projecao[2].itens[0].parcelaFutura).toBe(4);
  });

  it("calcula competência vigente do cartão após dia de fechamento", () => {
    expect(competenciaVigenteCartao("2026-11-29", 27)).toBe("2026-12");
    expect(competenciaVigenteCartao("2026-11-25", 27)).toBe("2026-11");
    expect(competenciaVigenteCartao("2026-12-29", 27)).toBe("2027-01");
  });
});

describe("web/useCalculadoraMotor", () => {
  it("calcula operações com precisão decimal e trata divisão por zero", () => {
    expect(calcularOperacao(0.1, 0.2, "+")).toBe(0.3);
    expect(calcularOperacao(10, 0, "/")).toBeNull();
  });

  it("aplica porcentagem financeira em soma/subtração e formata pt-BR", () => {
    expect(aplicarPorcentagem(450, 10, "-")).toBe(45);
    expect(aplicarPorcentagem(null, 25, null)).toBe(0.25);
    expect(formatarVisorBr("1234.5")).toBe("1.234,5");
    expect(formatarMoedaCopia(1234.5)).toBe("1.234,50");
  });
});

describe("web/useSaldoConta", () => {
  const { paraCentavos } = useMoney();

  it("formata centavos inteiros positivos, zero e negativos para input com ida e volta", () => {
    for (const valor of [0, 5, 100, 123456, -50025, -1000000]) {
      const texto = formatarCentavosParaInput(valor);
      expect(paraCentavos(texto, { permitirZero: true, permitirNegativo: true })).toBe(valor);
    }
    expect(formatarCentavosParaInput(0)).toBe("0,00");
    expect(formatarCentavosParaInput(123456)).toBe("1.234,56");
    expect(formatarCentavosParaInput(-50025)).toBe("-500,25");
  });

  it("calcula novo saldo inicial para atingir saldo atual desejado preservando movimentações pagas", () => {
    // saldoInicial = 100,00; saldoDisponivel = 150,00 (movimentações pagas = +50,00)
    expect(calcularSaldoInicialParaSaldoAtual(10000, 15000, 20000)).toBe(15000);
    // saldo negativo: saldoInicial = -50,00; saldoDisponivel = -120,00 (movimentações = -70,00)
    expect(calcularSaldoInicialParaSaldoAtual(-5000, -12000, 0)).toBe(7000);
    // sem movimentações
    expect(calcularSaldoInicialParaSaldoAtual(0, 0, -25050)).toBe(-25050);
  });

  it("projeta saldo atual resultante a partir de um novo saldo inicial", () => {
    // saldoInicial = 100,00; saldoDisponivel = 150,00 (movimentações = +50,00)
    expect(calcularSaldoAtualParaSaldoInicial(10000, 15000, 25000)).toBe(30000);
    expect(calcularSaldoAtualParaSaldoInicial(10000, 15000, -10000)).toBe(-5000);
  });
});

describe("web/useMoney — máscara BRL em tempo real", () => {
  it("formata centavos inteiros para máscara BRL sem símbolo", () => {
    expect(formatarMascaraBRL(null)).toBe("");
    expect(formatarMascaraBRL(0)).toBe("0,00");
    expect(formatarMascaraBRL(1)).toBe("0,01");
    expect(formatarMascaraBRL(123456)).toBe("1.234,56");
    expect(formatarMascaraBRL(-50025)).toBe("-500,25");
  });

  it("extrai centavos ignorando letras/símbolos e respeitando limite de dígitos", () => {
    expect(extrairCentavosDeDigitos("")).toBeNull();
    expect(extrairCentavosDeDigitos("abc")).toBeNull();
    expect(extrairCentavosDeDigitos("1")).toBe(1);
    expect(extrairCentavosDeDigitos("R$ 1.234,56abc")).toBe(123456);
    expect(extrairCentavosDeDigitos("-500,25", { permitirNegativo: true })).toBe(-50025);
    expect(extrairCentavosDeDigitos("-500,25", { permitirNegativo: false })).toBe(50025);
    expect(extrairCentavosDeDigitos("123456789012345")).toBe(1234567890123);
  });
});
