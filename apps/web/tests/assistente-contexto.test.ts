import { describe, expect, it } from "vitest";
import { montarContextoAssistente } from "../src/composables/assistenteContexto";
import { obterSugestoesAssistente } from "../src/composables/sugestoesAssistente";
import type { RadarResposta } from "orcamento-familiar-contracts";

const radarVazio: RadarResposta = {
  referenciaData: "2026-12-25",
  referenciaCompetencia: "2026-12",
  atrasados: [],
  vencendoEm7Dias: [],
  faturasFechadasNaoPagas: [],
  importacoesFaltantes: [],
};

describe("assistenteContexto", () => {
  it("inclui rota, competência, contaId no extrato e cartaoId em /cartoes", () => {
    expect(montarContextoAssistente("/contas/7/extrato", "?m=2026-12", "2026-12")).toEqual({
      rota: "/contas/7/extrato",
      competencia: "2026-12",
      contaId: 7,
    });
    expect(montarContextoAssistente("/cartoes", "?cartao=3&m=2026-12", "2026-12")).toEqual({
      rota: "/cartoes",
      competencia: "2026-12",
      cartaoId: 3,
    });
    expect(montarContextoAssistente("/cartoes", "?cartaoId=4", "2026-11")).toEqual({
      rota: "/cartoes",
      competencia: "2026-11",
      cartaoId: 4,
    });
    expect(montarContextoAssistente("/lancamentos", "", "2026-12")).toEqual({
      rota: "/lancamentos",
      competencia: "2026-12",
    });
    expect(
      montarContextoAssistente("/contas/abc/extrato", "", "competencia-invalida"),
    ).toEqual({ rota: "/contas/abc/extrato" });
  });
});

describe("sugestoesAssistente", () => {
  it("varia por rota e usa a competência atual sem sugerir recursos inexistentes", () => {
    const cartoes = obterSugestoesAssistente({
      rota: "/cartoes",
      competencia: "2026-12",
      radar: {
        ...radarVazio,
        faturasFechadasNaoPagas: [
          {
            cartaoId: 1,
            cartaoNome: "Cartão Azul",
            competencia: "2026-11",
            dataFechamento: "2026-11-27",
            dataVencimento: "2026-12-05",
            pendenteCents: 5000,
            qtdItensPendentes: 2,
          },
        ],
      },
    });
    expect(cartoes[0]).toContain("Cartão Azul");
    expect(cartoes.join(" ")).toContain("12/2026");

    const contas = obterSugestoesAssistente({
      rota: "/contas",
      competencia: "2026-12",
      radar: radarVazio,
    });
    expect(contas[0]).toContain("saldo das contas");
    expect(contas.every((s) => !/investimento|voz/i.test(s))).toBe(true);
    expect(contas.join(" ")).toContain("12/2026");
  });
});
