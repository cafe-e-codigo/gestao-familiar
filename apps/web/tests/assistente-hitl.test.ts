import { describe, expect, it } from "vitest";
import {
  criarRascunhoHitl,
  ehDataValida,
  validarRascunhoHitl,
} from "../src/composables/assistenteHitl";

const HOJE = "2026-12-26";

const BASE_CRIAR = {
  tipo: "saida",
  descricao: " Mercado ",
  valorCents: 12345,
  contaId: 1,
  categoriaId: 2,
  contaDestinoId: null,
} as const;

describe("assistenteHitl — payloads HITL editáveis", () => {
  it("data de lançamento é hoje e vencimento inicial vem de snapshot.dataVencimento", () => {
    const rascunho = criarRascunhoHitl(
      "criar_lancamento",
      {
        ...BASE_CRIAR,
        data: "2026-12-25",
        dataVencimento: "2027-01-10",
        jaPago: true,
      },
      HOJE,
    );
    expect(rascunho).toMatchObject({
      acao: "criar_lancamento",
      data: HOJE,
      dataVencimento: "2027-01-10",
    });

    const { payload, erros } = validarRascunhoHitl(rascunho, HOJE);
    expect(erros).toEqual({});
    expect(payload).toEqual({
      tipo: "saida",
      descricao: "Mercado",
      valorCents: 12345,
      data: HOJE,
      dataVencimento: "2027-01-10",
      contaId: 1,
      categoriaId: 2,
      contaDestinoId: null,
      repeticao: "unico",
      jaPago: true,
    });
  });

  it("vencimento inicial faz fallback para snapshot.data quando dataVencimento não existe", () => {
    const rascunho = criarRascunhoHitl(
      "criar_lancamento",
      {
        ...BASE_CRIAR,
        data: "2027-01-15",
      },
      HOJE,
    );
    expect(rascunho).toMatchObject({
      data: HOJE,
      dataVencimento: "2027-01-15",
    });

    const { payload, erros } = validarRascunhoHitl(rascunho, HOJE);
    expect(erros).toEqual({});
    expect(payload).toMatchObject({
      data: HOJE,
      dataVencimento: "2027-01-15",
    });
  });

  it("edição do vencimento mantém data de lançamento em hoje", () => {
    const rascunho = criarRascunhoHitl(
      "criar_lancamento",
      {
        ...BASE_CRIAR,
        dataVencimento: "2027-01-10",
      },
      HOJE,
    );
    const editado = { ...rascunho, dataVencimento: "2027-02-05" };
    const { payload, erros } = validarRascunhoHitl(editado, HOJE);
    expect(erros).toEqual({});
    expect(payload).toMatchObject({
      data: HOJE,
      dataVencimento: "2027-02-05",
    });
  });

  it("bloqueia vencimento igual à data de lançamento (hoje)", () => {
    const rascunho = criarRascunhoHitl(
      "criar_lancamento",
      {
        ...BASE_CRIAR,
        dataVencimento: HOJE,
      },
      HOJE,
    );
    const resultado = validarRascunhoHitl(rascunho, HOJE);
    expect(resultado.payload).toBeNull();
    expect(resultado.erros.dataVencimento).toBeDefined();

    const igualAposEdicao = { ...rascunho, dataVencimento: HOJE };
    const resultadoEdicao = validarRascunhoHitl(igualAposEdicao, HOJE);
    expect(resultadoEdicao.payload).toBeNull();
    expect(resultadoEdicao.erros.dataVencimento).toBeDefined();
  });

  it("usa o hoje informado na validação quando o dia vira", () => {
    const rascunho = criarRascunhoHitl(
      "criar_lancamento",
      {
        ...BASE_CRIAR,
        dataVencimento: HOJE,
      },
      HOJE,
    );
    const amanha = "2026-12-27";
    const { payload, erros } = validarRascunhoHitl(rascunho, amanha);
    expect(erros).toEqual({});
    expect(payload).toMatchObject({
      data: amanha,
      dataVencimento: HOJE,
    });
  });

  it("valida transferência, parcelamento e datas de calendário", () => {
    const invalido = criarRascunhoHitl(
      "criar_lancamento",
      {
        tipo: "transferencia",
        descricao: "Entre contas",
        valorCents: 1000,
        data: "2026-02-30",
        contaId: 1,
        categoriaId: 2,
        contaDestinoId: 1,
        repeticao: "parcelado",
        quantidadeRepeticoes: 1,
      },
      HOJE,
    );
    const resultado = validarRascunhoHitl(invalido, HOJE);
    expect(resultado.payload).toBeNull();
    expect(resultado.erros.dataVencimento).toBeDefined();
    expect(resultado.erros.contaDestinoId).toBeDefined();
    expect(resultado.erros.repeticao).toBeDefined();
    expect(resultado.erros.quantidadeRepeticoes).toBeDefined();
    expect(ehDataValida("2026-02-28")).toBe(true);
    expect(ehDataValida("2026-02-30")).toBe(false);
  });

  it("vencimento vazio ou inválido gera erro", () => {
    const vazio = criarRascunhoHitl(
      "criar_lancamento",
      {
        ...BASE_CRIAR,
        data: "",
      },
      HOJE,
    );
    const resultadoVazio = validarRascunhoHitl(vazio, HOJE);
    expect(resultadoVazio.payload).toBeNull();
    expect(resultadoVazio.erros.dataVencimento).toBeDefined();

    const semDatas = criarRascunhoHitl("criar_lancamento", { ...BASE_CRIAR }, HOJE);
    const resultadoSemDatas = validarRascunhoHitl(semDatas, HOJE);
    expect(resultadoSemDatas.payload).toBeNull();
    expect(resultadoSemDatas.erros.dataVencimento).toBeDefined();

    const invalido = criarRascunhoHitl(
      "criar_lancamento",
      {
        ...BASE_CRIAR,
        dataVencimento: "05/02/2027",
      },
      HOJE,
    );
    const resultadoInvalido = validarRascunhoHitl(invalido, HOJE);
    expect(resultadoInvalido.payload).toBeNull();
    expect(resultadoInvalido.erros.dataVencimento).toBeDefined();
  });

  it("inclui quantidade e modo no parcelado válido", () => {
    const rascunho = criarRascunhoHitl(
      "criar_lancamento",
      {
        tipo: "saida",
        descricao: "Notebook",
        valorCents: 60000,
        dataVencimento: "2027-01-25",
        contaId: 1,
        categoriaId: 2,
        contaDestinoId: null,
        repeticao: "parcelado",
        quantidadeRepeticoes: 6,
        modoValorParcelado: "total",
      },
      HOJE,
    );
    const { payload, erros } = validarRascunhoHitl(rascunho, HOJE);
    expect(erros).toEqual({});
    expect(payload).toMatchObject({
      repeticao: "parcelado",
      quantidadeRepeticoes: 6,
      modoValorParcelado: "total",
      data: HOJE,
      dataVencimento: "2027-01-25",
    });
  });

  it("monta payload de pagar_lancamento e pagar_fatura conforme schema", () => {
    const pagar = validarRascunhoHitl(
      criarRascunhoHitl("pagar_lancamento", { lancamentoId: 9, pagoEm: "2026-12-25" }, HOJE),
      HOJE,
    );
    expect(pagar.erros).toEqual({});
    expect(pagar.payload).toEqual({ lancamentoId: 9, pagoEm: "2026-12-25" });

    const faturaSemConta = validarRascunhoHitl(
      criarRascunhoHitl(
        "pagar_fatura",
        {
          cartaoId: 4,
          competencia: "2026-12",
          contaPagamentoId: null,
        },
        HOJE,
      ),
      HOJE,
    );
    expect(faturaSemConta.payload).toEqual({ cartaoId: 4, competencia: "2026-12" });

    const faturaComConta = validarRascunhoHitl(
      criarRascunhoHitl(
        "pagar_fatura",
        {
          cartaoId: 4,
          competencia: "2026-12",
          contaPagamentoId: 3,
        },
        HOJE,
      ),
      HOJE,
    );
    expect(faturaComConta.payload).toEqual({
      cartaoId: 4,
      competencia: "2026-12",
      contaPagamentoId: 3,
    });

    const invalida = validarRascunhoHitl(
      criarRascunhoHitl("pagar_fatura", { cartaoId: 4, competencia: "12/2026" }, HOJE),
      HOJE,
    );
    expect(invalida.payload).toBeNull();
    expect(invalida.erros.competencia).toBeDefined();
  });
});
