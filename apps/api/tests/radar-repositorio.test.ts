/**
 * Testes de integração do Radar Financeiro contra PostgreSQL real
 * (schema isolado). Cobre cartões (competência esperada compatível com
 * `paraCartaoComResumo`, fechamento por vencimento real) e contas (regra mensal).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Conexao } from "../src/adapters/persistence/conexao.js";
import { RadarRepositorioPostgres } from "../src/adapters/persistence/assistente-repositorio.js";
import { executarMigracao } from "../src/infrastructure/runner-migracao.js";
import { criarSchemaTeste } from "./helpers/pg-test.js";

const AGORA = "2026-12-26T12:00:00.000Z";

describe("RadarRepositorioPostgres — integração", () => {
  let limparSchema: () => Promise<void>;
  let conexao: Conexao;
  let radar: RadarRepositorioPostgres;

  beforeAll(async () => {
    const schema = await criarSchemaTeste("radar");
    limparSchema = schema.limpar;
    await executarMigracao({ databaseUrl: schema.databaseUrl, log: () => {} });
    conexao = Conexao.abrir(schema.databaseUrl);
    radar = new RadarRepositorioPostgres(conexao);
  });

  afterAll(async () => {
    if (conexao) await conexao.fechar();
    if (limparSchema) await limparSchema();
  });

  async function criarBase(): Promise<{
    usuarioId: number;
    contaId: number;
    categoriaId: number;
  }> {
    const u = await conexao.query<{ id: number }>(
      `INSERT INTO usuario (nome, senha_hash, criado_em, atualizado_em)
       VALUES ('Teste Radar', 'hash', $1, $1) RETURNING id`,
      [AGORA],
    );
    const usuarioId = Number(u.rows[0]!.id);

    const c = await conexao.query<{ id: number }>(
      `INSERT INTO conta
         (usuario_id, nome, tipo, saldo_inicial_centavos, criado_em, atualizado_em)
       VALUES ($1, 'Conta Principal', 'corrente', 0, $2, $2) RETURNING id`,
      [usuarioId, AGORA],
    );
    const contaId = Number(c.rows[0]!.id);

    const cat = await conexao.query<{ id: number }>(
      `INSERT INTO categoria (usuario_id, nome, padrao, criado_em, atualizado_em)
       VALUES ($1, 'Outros', 0, $2, $2) RETURNING id`,
      [usuarioId, AGORA],
    );
    const categoriaId = Number(cat.rows[0]!.id);

    return { usuarioId, contaId, categoriaId };
  }

  async function criarCartao(
    base: { usuarioId: number; contaId: number },
    nome: string,
    diaFechamento: number,
  ): Promise<number> {
    const res = await conexao.query<{ id: number }>(
      `INSERT INTO cartao
         (usuario_id, conta_pagamento_id, nome, bandeira, ultimos_digitos,
          limite_centavos, dia_fechamento, criado_em, atualizado_em)
       VALUES ($1, $2, $3, 'visa', '1234', 100000, $4, $5, $5) RETURNING id`,
      [base.usuarioId, base.contaId, nome, diaFechamento, AGORA],
    );
    return Number(res.rows[0]!.id);
  }

  async function inserirItemFatura(params: {
    usuarioId: number;
    contaId: number;
    categoriaId: number;
    cartaoId: number;
    competencia: string;
    dataVencimento: string | null;
    pagoEm: string | null;
    valorCentavos?: number;
  }): Promise<number> {
    const res = await conexao.query<{ id: number }>(
      `INSERT INTO lancamento
         (usuario_id, conta_id, categoria_id, tipo, descricao, valor_centavos,
          data, pago_em, recorrente, fonte, cartao_id, fatura_competencia,
          fatura_vencimento, criado_em, atualizado_em)
       VALUES ($1, $2, $3, 'saida', 'Item de fatura', $4, $5, $6, 0, 'importacao',
               $7, $8, $9, $10, $10)
       RETURNING id`,
      [
        params.usuarioId,
        params.contaId,
        params.categoriaId,
        params.valorCentavos ?? 10000,
        `${params.competencia}-01`,
        params.pagoEm,
        params.cartaoId,
        params.competencia,
        params.dataVencimento,
        AGORA,
      ],
    );
    return Number(res.rows[0]!.id);
  }

  async function inserirImportacaoCartao(params: {
    usuarioId: number;
    cartaoId: number;
    competencia: string;
  }): Promise<void> {
    await conexao.query(
      `INSERT INTO importacao
         (usuario_id, fonte, arquivo_hash, arquivo_nome, linhas_total, linhas_novas,
          criado_em, processado_em, cartao_id, competencia)
       VALUES ($1, 'fatura_pdf', $2, 'fatura.pdf', 1, 1, $3, $3, $4, $5)`,
      [
        params.usuarioId,
        `hash-${params.cartaoId}-${params.competencia}`,
        AGORA,
        params.cartaoId,
        params.competencia,
      ],
    );
  }

  it("cartão com fatura 2027-01 importada e pendente não alerta importação faltante mesmo com calendário em 2026-12", async () => {
    const base = await criarBase();
    const cartaoId = await criarCartao(base, "Tenda Atacado", 20);
    await inserirItemFatura({
      ...base,
      cartaoId,
      competencia: "2027-01",
      dataVencimento: "2027-01-10",
      pagoEm: null,
    });
    await inserirImportacaoCartao({
      usuarioId: base.usuarioId,
      cartaoId,
      competencia: "2027-01",
    });

    const resultado = await radar.consultar(base.usuarioId, "2026-12-26");

    expect(
      resultado.importacoesFaltantes.filter(
        (i) => i.origemTipo === "cartao" && i.origemId === cartaoId,
      ),
    ).toEqual([]);
  });

  it("cartão sem importação da competência vigente aparece quando a fatura já fechou", async () => {
    const base = await criarBase();
    const cartaoId = await criarCartao(base, "Cartão Sem Importação", 20);

    // 2026-12-20: diaHoje == diaFechamento => competência de calendário 2026-12,
    // fechamento em 2026-12-20 <= hoje.
    const resultado = await radar.consultar(base.usuarioId, "2026-12-20");

    expect(resultado.importacoesFaltantes).toContainEqual({
      origemTipo: "cartao",
      origemId: cartaoId,
      origemNome: "Cartão Sem Importação",
      competencia: "2026-12",
    });
  });

  it("fatura fechada pela data de vencimento real aparece em faturasFechadasNaoPagas e some após pagamento", async () => {
    const base = await criarBase();
    const cartaoId = await criarCartao(base, "Cartão Vencimento Real", 20);
    const itemId = await inserirItemFatura({
      ...base,
      cartaoId,
      competencia: "2027-01",
      dataVencimento: "2027-01-10",
      pagoEm: null,
    });

    const antes = await radar.consultar(base.usuarioId, "2026-12-26");
    expect(antes.faturasFechadasNaoPagas).toContainEqual({
      cartaoId,
      cartaoNome: "Cartão Vencimento Real",
      competencia: "2027-01",
      dataFechamento: "2026-12-20",
      dataVencimento: "2027-01-10",
      pendenteCents: 10000,
      qtdItensPendentes: 1,
    });

    await conexao.query(
      `UPDATE lancamento SET pago_em = $1, atualizado_em = $1 WHERE id = $2`,
      [AGORA, itemId],
    );

    const depois = await radar.consultar(base.usuarioId, "2026-12-26");
    expect(depois.faturasFechadasNaoPagas).toEqual([]);
  });

  it("cartão com fatura paga recente usa a próxima competência e não alerta ciclo ainda não fechado", async () => {
    const base = await criarBase();
    const cartaoId = await criarCartao(base, "Cartão Pago Recente", 20);
    await inserirItemFatura({
      ...base,
      cartaoId,
      competencia: "2026-12",
      dataVencimento: "2026-12-10",
      pagoEm: "2026-12-10T12:00:00.000Z",
    });

    // Calendário (dia 26 > fechamento 20) aponta 2027-01; fatura paga é 2026-12
    // => próxima competência 2027-01, ainda não fechada em 2026-12-26.
    const resultado = await radar.consultar(base.usuarioId, "2026-12-26");

    expect(
      resultado.importacoesFaltantes.filter(
        (i) => i.origemTipo === "cartao" && i.origemId === cartaoId,
      ),
    ).toEqual([]);
    expect(resultado.faturasFechadasNaoPagas).toEqual([]);
  });

  it("radar após o fechamento alerta a última competência fechada para cartão sem lançamentos e com última fatura paga", async () => {
    const base = await criarBase();
    const cartaoSemLancamentos = await criarCartao(base, "Sem Lançamentos", 20);
    const cartaoUltimaPaga = await criarCartao(base, "Última Paga Anterior", 20);
    await inserirItemFatura({
      ...base,
      cartaoId: cartaoUltimaPaga,
      competencia: "2026-11",
      dataVencimento: "2026-12-10",
      pagoEm: "2026-12-10T12:00:00.000Z",
    });

    // 2026-12-21 > fechamento (dia 20): a fatura fechada é 2026-12, mesmo que
    // o calendário de fatura aberta já aponte 2027-01.
    const resultado = await radar.consultar(base.usuarioId, "2026-12-21");

    expect(resultado.importacoesFaltantes).toContainEqual({
      origemTipo: "cartao",
      origemId: cartaoSemLancamentos,
      origemNome: "Sem Lançamentos",
      competencia: "2026-12",
    });
    expect(resultado.importacoesFaltantes).toContainEqual({
      origemTipo: "cartao",
      origemId: cartaoUltimaPaga,
      origemNome: "Última Paga Anterior",
      competencia: "2026-12",
    });
  });

  it("fatura parcialmente paga permanece em faturasFechadasNaoPagas com saldo restante e é competência pendente", async () => {
    const base = await criarBase();
    const cartaoId = await criarCartao(base, "Cartão Parcial", 20);
    await inserirItemFatura({
      ...base,
      cartaoId,
      competencia: "2027-01",
      dataVencimento: "2027-01-10",
      pagoEm: null,
      valorCentavos: 10000,
    });
    await inserirItemFatura({
      ...base,
      cartaoId,
      competencia: "2027-01",
      dataVencimento: "2027-01-10",
      pagoEm: "2026-12-21T12:00:00.000Z",
      valorCentavos: 5000,
    });

    const resultado = await radar.consultar(base.usuarioId, "2026-12-26");

    expect(resultado.faturasFechadasNaoPagas).toContainEqual({
      cartaoId,
      cartaoNome: "Cartão Parcial",
      competencia: "2027-01",
      dataFechamento: "2026-12-20",
      dataVencimento: "2027-01-10",
      pendenteCents: 10000,
      qtdItensPendentes: 1,
    });
    expect(resultado.importacoesFaltantes).toContainEqual({
      origemTipo: "cartao",
      origemId: cartaoId,
      origemNome: "Cartão Parcial",
      competencia: "2027-01",
    });
  });

  it("importar fatura fechada não remove de faturasFechadasNaoPagas", async () => {
    const base = await criarBase();
    const cartaoId = await criarCartao(base, "Cartão Importado", 20);
    await inserirItemFatura({
      ...base,
      cartaoId,
      competencia: "2027-01",
      dataVencimento: "2027-01-10",
      pagoEm: null,
    });
    await inserirImportacaoCartao({
      usuarioId: base.usuarioId,
      cartaoId,
      competencia: "2027-01",
    });

    const resultado = await radar.consultar(base.usuarioId, "2026-12-26");

    expect(resultado.faturasFechadasNaoPagas).toContainEqual({
      cartaoId,
      cartaoNome: "Cartão Importado",
      competencia: "2027-01",
      dataFechamento: "2026-12-20",
      dataVencimento: "2027-01-10",
      pendenteCents: 10000,
      qtdItensPendentes: 1,
    });
    expect(
      resultado.importacoesFaltantes.filter(
        (i) => i.origemTipo === "cartao" && i.origemId === cartaoId,
      ),
    ).toEqual([]);
  });

  it("contas continuam usando a competência mensal de calendário", async () => {
    const base = await criarBase();
    const semImportacao = await conexao.query<{ id: number }>(
      `INSERT INTO conta
         (usuario_id, nome, tipo, saldo_inicial_centavos, criado_em, atualizado_em, importacao_mensal)
       VALUES ($1, 'Conta Mensal Pendente', 'corrente', 0, $2, $2, TRUE) RETURNING id`,
      [base.usuarioId, AGORA],
    );
    const comImportacao = await conexao.query<{ id: number }>(
      `INSERT INTO conta
         (usuario_id, nome, tipo, saldo_inicial_centavos, criado_em, atualizado_em, importacao_mensal)
       VALUES ($1, 'Conta Mensal Importada', 'corrente', 0, $2, $2, TRUE) RETURNING id`,
      [base.usuarioId, AGORA],
    );
    const contaImportadaId = Number(comImportacao.rows[0]!.id);
    await conexao.query(
      `INSERT INTO importacao
         (usuario_id, fonte, arquivo_hash, arquivo_nome, linhas_total, linhas_novas,
          criado_em, processado_em, conta_id, competencia)
       VALUES ($1, 'extrato_ofx', $2, 'extrato.ofx', 1, 1, $3, $3, $4, '2026-12')`,
      [base.usuarioId, `hash-conta-${contaImportadaId}`, AGORA, contaImportadaId],
    );

    const resultado = await radar.consultar(base.usuarioId, "2026-12-26");
    const contas = resultado.importacoesFaltantes.filter((i) => i.origemTipo === "conta");

    expect(contas).toContainEqual({
      origemTipo: "conta",
      origemId: Number(semImportacao.rows[0]!.id),
      origemNome: "Conta Mensal Pendente",
      competencia: "2026-12",
    });
    expect(contas.some((c) => c.origemId === contaImportadaId)).toBe(false);
  });
});
