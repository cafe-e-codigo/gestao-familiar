import { describe, expect, it } from "vitest";
import {
  criarRascunhoHitl,
  ehDataValida,
  validarRascunhoHitl,
} from "../src/composables/assistenteHitl";

const BASE_CRIAR = {
  tipo: "saida",
  descricao: " Mercado ",
  valorCents: 12345,
  contaId: 1,
  categoriaId: 2,
  contaDestinoId: null,
} as const;

describe("assistenteHitl — payloads HITL editáveis", () => {
  it("snapshot só com data preenche data e dataVencimento com o mesmo valor", () => {
    const rascunho = criarRascunhoHitl("criar_lancamento", {
      ...BASE_CRIAR,
      data: "2026-12-25",
      jaPago: true,
    });
    expect(rascunho).toMatchObject({
      acao: "criar_lancamento",
      data: "2026-12-25",
      dataVencimento: "2026-12-25",
    });

    const { payload, erros } = validarRascunhoHitl(rascunho);
    expect(erros).toEqual({});
    expect(payload).toEqual({
      tipo: "saida",
      descricao: "Mercado",
      valorCents: 12345,
      data: "2026-12-25",
      dataVencimento: "2026-12-25",
      contaId: 1,
      categoriaId: 2,
      contaDestinoId: null,
      repeticao: "unico",
      jaPago: true,
    });
  });

  it("snapshot com dataVencimento diferente de data usa o vencimento como data principal", () => {
    const rascunho = criarRascunhoHitl("criar_lancamento", {
      ...BASE_CRIAR,
      data: "2026-12-25",
      dataVencimento: "2027-01-10",
    });
    expect(rascunho).toMatchObject({
      data: "2027-01-10",
      dataVencimento: "2027-01-10",
    });

    const { payload, erros } = validarRascunhoHitl(rascunho);
    expect(erros).toEqual({});
    expect(payload).toMatchObject({
      data: "2027-01-10",
      dataVencimento: "2027-01-10",
    });
  });

  it("edição do vencimento reflete em data e dataVencimento no payload", () => {
    const rascunho = criarRascunhoHitl("criar_lancamento", {
      ...BASE_CRIAR,
      data: "2026-12-25",
    });
    const editado = { ...rascunho, dataVencimento: "2027-02-05", data: "2027-02-05" };
    const { payload, erros } = validarRascunhoHitl(editado);
    expect(erros).toEqual({});
    expect(payload).toMatchObject({
      data: "2027-02-05",
      dataVencimento: "2027-02-05",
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
    expect(resultado.erros.dataVencimento).toBeDefined();
    expect(resultado.erros.contaDestinoId).toBeDefined();
    expect(resultado.erros.repeticao).toBeDefined();
    expect(resultado.erros.quantidadeRepeticoes).toBeDefined();
    expect(ehDataValida("2026-02-28")).toBe(true);
    expect(ehDataValida("2026-02-30")).toBe(false);
  });

  it("vencimento vazio ou inválido gera erro", () => {
    const vazio = criarRascunhoHitl("criar_lancamento", {
      ...BASE_CRIAR,
      data: "",
    });
    const resultadoVazio = validarRascunhoHitl(vazio);
    expect(resultadoVazio.payload).toBeNull();
    expect(resultadoVazio.erros.dataVencimento).toBeDefined();

    const invalido = criarRascunhoHitl("criar_lancamento", {
      ...BASE_CRIAR,
      dataVencimento: "05/02/2027",
    });
    const resultadoInvalido = validarRascunhoHitl(invalido);
    expect(resultadoInvalido.payload).toBeNull();
    expect(resultadoInvalido.erros.dataVencimento).toBeDefined();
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
      data: "2026-12-25",
      dataVencimento: "2026-12-25",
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
