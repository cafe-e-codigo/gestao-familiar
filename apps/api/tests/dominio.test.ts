/**
 * Testes de domínio (SPEC-TECH §5.1 runner + provas): VOs, invariantes e
 * transições de estado — TS puro, sem I/O (R1).
 */
import { describe, expect, it } from "vitest";
import {
  CATEGORIAS_PADRAO,
  Competencia,
  Data,
  Dinheiro,
  Lancamento,
  LancamentoJaPagoError,
  RegraDeNegocioError,
  avancarMesesData,
  dividirParcelasCents,
} from "../src/domain/index.js";

const AGORA = "2026-09-30T12:00:00.000Z";

const lancamento = (extras: Partial<Parameters<typeof Lancamento.criar>[0]> = {}) =>
  Lancamento.criar(
    {
      usuarioId: 1,
      contaId: 10,
      categoriaId: 20,
      contaDestinoId: null,
      tipo: "saida",
      descricao: "Mercado",
      valorCents: 5000,
      data: "2026-09-01",
      ...extras,
    },
    AGORA,
  );

describe("Dinheiro", () => {
  it("recusa float/decimal — só centavos inteiros", () => {
    expect(() => Dinheiro.de(10.5)).toThrow(RegraDeNegocioError);
    expect(Dinheiro.de(10).centavos).toBe(10);
  });

  it("soma e subtrai em centavos", () => {
    expect(Dinheiro.de(100).mais(Dinheiro.de(250)).centavos).toBe(350);
    expect(Dinheiro.de(300).menos(Dinheiro.de(120)).centavos).toBe(180);
  });
});

describe("Data e Competência", () => {
  it("valida formato e calendário real", () => {
    expect(() => Data.de("2026-13-01")).toThrow(RegraDeNegocioError);
    expect(() => Data.de("2026-02-30")).toThrow(RegraDeNegocioError);
    expect(Data.de("2026-02-28").toString()).toBe("2026-02-28");
  });

  it("competência: regex estrita + início/fim sem strftime", () => {
    expect(() => Competencia.de("2026-13")).toThrow(RegraDeNegocioError);
    const competencia = Competencia.de("2026-02");
    expect(competencia.inicio().toString()).toBe("2026-02-01");
    expect(competencia.fim().toString()).toBe("2026-02-28");
    expect(Competencia.de("2028-02").fim().toString()).toBe("2028-02-29");
  });
});

describe("Lancamento — invariantes R2/R2-amend", () => {
  it("valor precisa ser maior que zero e descrição obrigatória", () => {
    expect(() => lancamento({ valorCents: 0 })).toThrow(RegraDeNegocioError);
    expect(() => lancamento({ descricao: "   " })).toThrow(RegraDeNegocioError);
  });

  it("transferência é linha única: exige destino ≠ origem", () => {
    expect(() => lancamento({ tipo: "transferencia", contaDestinoId: null })).toThrow(
      /conta de destino/,
    );
    expect(() => lancamento({ tipo: "transferencia", contaDestinoId: 10 })).toThrow(
      /diferente da origem/,
    );
    expect(
      lancamento({ tipo: "transferencia", contaDestinoId: 11 }).contaDestinoId,
    ).toBe(11);
  });

  it("conta de destino só existe em transferência", () => {
    expect(() => lancamento({ tipo: "saida", contaDestinoId: 11 })).toThrow(
      RegraDeNegocioError,
    );
  });

  it("transições: pagar → pago; pagar 2× = 409 lancamento-pago", () => {
    const pendente = lancamento();
    expect(pendente.status).toBe("pendente");
    const pago = pendente.pagar(AGORA);
    expect(pago.status).toBe("pago");
    expect(() => pago.pagar(AGORA)).toThrow(LancamentoJaPagoError);
  });

  it("R2-amend: pago não edita nem exclui — desfazer pagamento libera", () => {
    const pago = lancamento().pagar(AGORA);
    expect(() => pago.editar({ ...pagoParaDados(pago), descricao: "X" }, AGORA)).toThrow(
      LancamentoJaPagoError,
    );
    expect(() => pago.garantirExclusivel()).toThrow(LancamentoJaPagoError);

    const desfeito = pago.desfazerPagamento(AGORA);
    expect(desfeito.status).toBe("pendente");
    expect(() => desfeito.garantirExclusivel()).not.toThrow();
  });

  it("dataVencimento: faz fallback para data quando omitida e preserva quando informada", () => {
    const padrao = lancamento({ data: "2026-09-01" });
    expect(padrao.data.toString()).toBe("2026-09-01");
    expect(padrao.dataVencimento.toString()).toBe("2026-09-01");

    const distinto = lancamento({ data: "2026-09-01", dataVencimento: "2026-09-15" });
    expect(distinto.data.toString()).toBe("2026-09-01");
    expect(distinto.dataVencimento.toString()).toBe("2026-09-15");

    const editado = distinto.editar(
      { ...pagoParaDados(distinto), data: "2026-09-02", dataVencimento: "2026-10-05" },
      AGORA,
    );
    expect(editado.data.toString()).toBe("2026-09-02");
    expect(editado.dataVencimento.toString()).toBe("2026-10-05");
  });
});

describe("Referencial do primeiro acesso", () => {
  it("as 8 categorias padrão na ordem canônica", () => {
    expect(CATEGORIAS_PADRAO).toEqual([
      "Outros",
      "Renda",
      "Renda extra",
      "Alimentação",
      "Moradia",
      "Transporte",
      "Assinaturas",
      "Saúde",
    ]);
  });
});

describe("Recorrência mensal e divisão de parcelas", () => {
  it("avancarMesesData ajusta último dia do mês e virada de ano", () => {
    expect(avancarMesesData("2026-01-31", 0).toString()).toBe("2026-01-31");
    expect(avancarMesesData("2026-01-31", 1).toString()).toBe("2026-02-28");
    expect(avancarMesesData("2024-01-31", 1).toString()).toBe("2024-02-29");
    expect(avancarMesesData("2026-11-30", 2).toString()).toBe("2027-01-30");
  });

  it("dividirParcelasCents distribui centavos excedentes nas primeiras parcelas", () => {
    expect(dividirParcelasCents(12000, 3)).toEqual([4000, 4000, 4000]);
    expect(dividirParcelasCents(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(() => dividirParcelasCents(2, 3)).toThrow(RegraDeNegocioError);
    expect(() => dividirParcelasCents(100, 1)).toThrow(RegraDeNegocioError);
  });
});

function pagoParaDados(lancamento: Lancamento): Parameters<Lancamento["editar"]>[0] {
  return {
    usuarioId: lancamento.usuarioId,
    contaId: lancamento.contaId,
    categoriaId: lancamento.categoriaId,
    contaDestinoId: lancamento.contaDestinoId,
    tipo: lancamento.tipo,
    descricao: lancamento.descricao,
    valorCents: lancamento.valor.centavos,
    data: lancamento.data.toString(),
  };
}
