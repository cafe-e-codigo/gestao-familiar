import { describe, expect, it } from "vitest";
import {
  criarRascunhoHitl,
  ehDataValida,
  validarRascunhoHitl,
} from "../src/composables/assistenteHitl";

describe("assistenteHitl — payloads HITL editáveis", () => {
  it("monta payload de criar_lancamento em centavos e sem campos inválidos", () => {
    const rascunho = criarRascunhoHitl("criar_lancamento", {
      tipo: "saida",
      descricao: " Mercado ",
      valorCents: 12345,
      data: "2026-12-25",
      contaId: 1,
      categoriaId: 2,
      contaDestinoId: null,
      jaPago: true,
    });
    const { payload, erros } = validarRascunhoHitl(rascunho);
    expect(erros).toEqual({});
    expect(payload).toEqual({
      tipo: "saida",
      descricao: "Mercado",
      valorCents: 12345,
      data: "2026-12-25",
      contaId: 1,
      categoriaId: 2,
      contaDestinoId: null,
      repeticao: "unico",
      jaPago: true,
    });
  });

  it("valida transferência, parcelamento e datas de calendário", () => {
    const invalido = criarRascunhoHitl("criar_lancamento", {
      tipo: "transferencia",
      descricao: "Entre contas",
      valorCents: 1000,
      data: "2026-02-30",
      contaId: 1,
      categoriaId: 2,
      contaDestinoId: 1,
      repeticao: "parcelado",
      quantidadeRepeticoes: 1,
    });
    const resultado = validarRascunhoHitl(invalido);
    expect(resultado.payload).toBeNull();
    expect(resultado.erros.data).toBeDefined();
    expect(resultado.erros.contaDestinoId).toBeDefined();
    expect(resultado.erros.repeticao).toBeDefined();
    expect(resultado.erros.quantidadeRepeticoes).toBeDefined();
    expect(ehDataValida("2026-02-28")).toBe(true);
    expect(ehDataValida("2026-02-30")).toBe(false);
  });

  it("inclui quantidade e modo no parcelado válido", () => {
    const rascunho = criarRascunhoHitl("criar_lancamento", {
      tipo: "saida",
      descricao: "Notebook",
      valorCents: 60000,
      data: "2026-12-25",
      contaId: 1,
      categoriaId: 2,
      contaDestinoId: null,
      repeticao: "parcelado",
      quantidadeRepeticoes: 6,
      modoValorParcelado: "total",
    });
    const { payload, erros } = validarRascunhoHitl(rascunho);
    expect(erros).toEqual({});
    expect(payload).toMatchObject({
      repeticao: "parcelado",
      quantidadeRepeticoes: 6,
      modoValorParcelado: "total",
    });
  });

  it("monta payload de pagar_lancamento e pagar_fatura conforme schema", () => {
    const pagar = validarRascunhoHitl(
      criarRascunhoHitl("pagar_lancamento", { lancamentoId: 9, pagoEm: "2026-12-25" }),
    );
    expect(pagar.erros).toEqual({});
    expect(pagar.payload).toEqual({ lancamentoId: 9, pagoEm: "2026-12-25" });

    const faturaSemConta = validarRascunhoHitl(
      criarRascunhoHitl("pagar_fatura", {
        cartaoId: 4,
        competencia: "2026-12",
        contaPagamentoId: null,
      }),
    );
    expect(faturaSemConta.payload).toEqual({ cartaoId: 4, competencia: "2026-12" });

    const faturaComConta = validarRascunhoHitl(
      criarRascunhoHitl("pagar_fatura", {
        cartaoId: 4,
        competencia: "2026-12",
        contaPagamentoId: 3,
      }),
    );
    expect(faturaComConta.payload).toEqual({
      cartaoId: 4,
      competencia: "2026-12",
      contaPagamentoId: 3,
    });

    const invalida = validarRascunhoHitl(
      criarRascunhoHitl("pagar_fatura", { cartaoId: 4, competencia: "12/2026" }),
    );
    expect(invalida.payload).toBeNull();
    expect(invalida.erros.competencia).toBeDefined();
  });
});
