/**
 * Repositórios PostgreSQL — implementação das portas com `pg` encapsulado.
 * Conversões explícitas `Number(...)` em colunas BIGINT / SUM / COUNT (o driver
 * `pg` devolve int8/bigint como string por padrão).
 */
import { randomUUID } from "node:crypto";
import {
  calcularDataFechamento,
  calcularJanelaDatas,
  Cartao,
  Categoria,
  Competencia,
  conciliarItemExistente,
  Conta,
  criarIndiceConciliacao,
  Dinheiro,
  Lancamento,
  LancamentoJaPagoError,
  NaoEncontradoError,
} from "../../application/index.js";
import type {
  BandeiraCartao,
  CandidatosConciliacaoExtrato,
  CartaoComResumo,
  CartaoRepositorio,
  CategoriaRepositorio,
  ContaComSaldos,
  ContaRepositorio,
  DadosExtratoContaBruto,
  FaturaDoCartao,
  FiltroExtratoConta,
  FiltroLancamentos,
  GraficosDoMes,
  ItemExistenteCartao,
  ItemFaturaLista,
  ItemImportacaoConfirmada,
  LancamentoRepositorio,
  LinhaLancamentoLista,
  LinhaMovimentoExtratoBruta,
  Paginacao,
  ResultadoImportacaoExtrato,
  ResultadoImportacaoFatura,
  ResumoDoMes,
  SaudacaoRepositorio,
  TipoConta,
  TipoLancamento,
} from "../../application/index.js";
import type { Conexao } from "./conexao.js";
import { erroDeExclusao, erroDeInsercao } from "./erros-postgres.js";

/* ---------- rows ---------- */

interface RowLancamentoLista {
  id: string | number;
  tipo: TipoLancamento;
  descricao: string;
  valor_centavos: string | number;
  data: string;
  data_vencimento?: string | null;
  pago_em: string | null;
  conta_id: number;
  conta_nome: string;
  destino_id: number | null;
  destino_nome: string | null;
  categoria_id: number;
  categoria_nome: string;
  recorrente?: number | boolean | null;
  parcela_atual?: number | null;
  parcela_total?: number | null;
  serie_id?: string | null;
  fatura_cartao_id?: number | null;
  fatura_cartao_nome?: string | null;
  fatura_competencia?: string | null;
  fatura_qtd_itens?: number | null;
}

interface RowLancamento {
  id: number;
  usuario_id: number;
  conta_id: number;
  categoria_id: number;
  conta_destino_id: number | null;
  tipo: TipoLancamento;
  descricao: string;
  valor_centavos: string | number;
  data: string;
  data_vencimento: string | null;
  pago_em: string | null;
  fonte: string;
  chave_dedup: string | null;
  criado_em: string;
  atualizado_em: string;
  recorrente?: number | null;
  parcela_atual?: number | null;
  parcela_total?: number | null;
  serie_id?: string | null;
}

interface RowConta {
  id: number;
  usuario_id: number;
  nome: string;
  tipo: TipoConta;
  saldo_inicial_centavos: string | number;
  principal?: boolean;
  criado_em: string;
  atualizado_em: string;
  disponivel_centavos?: string | number;
  projetado_centavos?: string | number;
}

interface RowCategoria {
  id: number;
  usuario_id: number;
  nome: string;
  padrao: number;
  criado_em: string;
  atualizado_em: string;
}

/* ---------- helpers ---------- */

const paraLinha = (row: RowLancamentoLista): LinhaLancamentoLista => ({
  id: Number(row.id),
  tipo: row.tipo,
  descricao: row.descricao,
  valorCents: Number(row.valor_centavos),
  data: row.data,
  dataVencimento: row.data_vencimento ?? row.data,
  status: row.pago_em === null ? "pendente" : "pago",
  pagoEm: row.pago_em,
  conta: { id: Number(row.conta_id), nome: row.conta_nome },
  contaDestino:
    row.destino_id === null || row.destino_nome === null
      ? null
      : { id: Number(row.destino_id), nome: row.destino_nome },
  categoria: { id: Number(row.categoria_id), nome: row.categoria_nome },
  recorrente: Boolean(row.recorrente),
  parcelaAtual: row.parcela_atual ?? null,
  parcelaTotal: row.parcela_total ?? null,
  serieId: row.serie_id ?? null,
  faturaAgrupada:
    row.fatura_cartao_id !== undefined &&
    row.fatura_cartao_id !== null &&
    row.fatura_cartao_nome &&
    row.fatura_competencia &&
    row.fatura_qtd_itens
      ? {
          cartaoId: Number(row.fatura_cartao_id),
          cartaoNome: row.fatura_cartao_nome,
          competencia: row.fatura_competencia,
          quantidadeItens: Number(row.fatura_qtd_itens),
        }
      : null,
});

const paraEntidade = (row: RowLancamento): Lancamento =>
  Lancamento.restaurar(
    Number(row.id),
    {
      usuarioId: Number(row.usuario_id),
      contaId: Number(row.conta_id),
      categoriaId: Number(row.categoria_id),
      contaDestinoId: row.conta_destino_id === null ? null : Number(row.conta_destino_id),
      tipo: row.tipo,
      descricao: row.descricao,
      valorCents: Number(row.valor_centavos),
      data: row.data,
      dataVencimento: row.data_vencimento ?? row.data,
    },
    {
      pagoEm: row.pago_em,
      fonte: row.fonte,
      chaveDedup: row.chave_dedup,
      criadoEm: row.criado_em,
      atualizadoEm: row.atualizado_em,
      recorrente: Boolean(row.recorrente),
      parcelaAtual: row.parcela_atual ?? null,
      parcelaTotal: row.parcela_total ?? null,
      serieId: row.serie_id ?? null,
    },
  );

const paraContaComSaldos = (row: RowConta): ContaComSaldos => {
  const saldoInicial = Number(row.saldo_inicial_centavos);
  return {
    conta: Conta.restaurar(
      Number(row.id),
      Number(row.usuario_id),
      row.nome,
      row.tipo,
      Dinheiro.de(saldoInicial),
      row.criado_em,
      row.atualizado_em,
      Boolean(row.principal),
    ),
    saldoDisponivelCents:
      row.disponivel_centavos !== undefined ? Number(row.disponivel_centavos) : saldoInicial,
    saldoProjetadoCents:
      row.projetado_centavos !== undefined ? Number(row.projetado_centavos) : saldoInicial,
  };
};

/* ---------- lançamentos ---------- */

const SQL_LANCAMENTO_LISTA = `
SELECT l.id, l.tipo, l.descricao, l.valor_centavos, l.data,
       COALESCE(l.data_vencimento, l.fatura_vencimento, l.data) AS data_vencimento,
       l.pago_em,
       l.recorrente, l.parcela_atual, l.parcela_total, l.serie_id,
       c.id AS conta_id, c.nome AS conta_nome,
       cd.id AS destino_id, cd.nome AS destino_nome,
       cat.id AS categoria_id, cat.nome AS categoria_nome
  FROM lancamento l
  JOIN conta c     ON c.id  = l.conta_id AND c.usuario_id = l.usuario_id
  LEFT JOIN conta cd ON cd.id = l.conta_destino_id AND cd.usuario_id = l.usuario_id
  JOIN categoria cat ON cat.id = l.categoria_id AND cat.usuario_id = l.usuario_id`;

export const EXPR_DATA_EFETIVA = `CASE
  WHEN l.pago_em IS NOT NULL THEN
    TO_CHAR((l.pago_em::timestamptz AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM-DD')
  WHEN l.cartao_id IS NOT NULL AND l.fatura_competencia IS NOT NULL THEN
    COALESCE(
      l.fatura_vencimento,
      l.fatura_competencia || '-' || LPAD(
        EXTRACT(DAY FROM (TO_DATE(l.fatura_competencia || '-01', 'YYYY-MM-DD') + INTERVAL '1 month - 1 day'))::int::text,
        2,
        '0'
      )
    )
  ELSE COALESCE(l.data_vencimento, l.data)
END`;

export class LancamentoRepositorioPostgres implements LancamentoRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async inserir(lancamento: Lancamento): Promise<number> {
    try {
      const res = await this.conexao.query<{ id: number }>(
        `INSERT INTO lancamento
           (usuario_id, conta_id, categoria_id, conta_destino_id, tipo, descricao,
            valor_centavos, data, data_vencimento, pago_em, recorrente, parcela_atual,
            parcela_total, serie_id, fonte, importacao_id, chave_dedup, criado_em, atualizado_em)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NULL, $16, $17, $18)
         RETURNING id`,
        [
          lancamento.usuarioId,
          lancamento.contaId,
          lancamento.categoriaId,
          lancamento.contaDestinoId,
          lancamento.tipo,
          lancamento.descricao,
          lancamento.valor.centavos,
          lancamento.data.toString(),
          lancamento.dataVencimento.toString(),
          lancamento.pagoEm,
          lancamento.recorrente ? 1 : 0,
          lancamento.parcelaAtual,
          lancamento.parcelaTotal,
          lancamento.serieId,
          lancamento.fonte,
          lancamento.chaveDedup,
          lancamento.criadoEm,
          lancamento.atualizadoEm,
        ],
      );
      return Number(res.rows[0]!.id);
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async inserirVarios(lancamentos: Lancamento[]): Promise<number[]> {
    if (lancamentos.length === 0) return [];
    const serieId = randomUUID();
    try {
      return await this.conexao.transacao(async (client) => {
        const ids: number[] = [];
        for (const lancamento of lancamentos) {
          const res = await client.query<{ id: number }>(
            `INSERT INTO lancamento
               (usuario_id, conta_id, categoria_id, conta_destino_id, tipo, descricao,
                valor_centavos, data, data_vencimento, pago_em, recorrente, parcela_atual,
                parcela_total, serie_id, fonte, importacao_id, chave_dedup, criado_em, atualizado_em)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NULL, $16, $17, $18)
             RETURNING id`,
            [
              lancamento.usuarioId,
              lancamento.contaId,
              lancamento.categoriaId,
              lancamento.contaDestinoId,
              lancamento.tipo,
              lancamento.descricao,
              lancamento.valor.centavos,
              lancamento.data.toString(),
              lancamento.dataVencimento.toString(),
              lancamento.pagoEm,
              lancamento.recorrente ? 1 : 0,
              lancamento.parcelaAtual,
              lancamento.parcelaTotal,
              lancamento.serieId ?? serieId,
              lancamento.fonte,
              lancamento.chaveDedup,
              lancamento.criadoEm,
              lancamento.atualizadoEm,
            ],
          );
          ids.push(Number(res.rows[0]!.id));
        }
        return ids;
      });
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscar(ownerId: number, id: number): Promise<Lancamento | null> {
    const res = await this.conexao.query<RowLancamento>(
      `SELECT id, usuario_id, conta_id, categoria_id, conta_destino_id, tipo, descricao,
              valor_centavos, data, data_vencimento, pago_em, fonte, chave_dedup, criado_em, atualizado_em,
              recorrente, parcela_atual, parcela_total, serie_id
         FROM lancamento WHERE usuario_id = $1 AND id = $2`,
      [ownerId, id],
    );
    const row = res.rows[0];
    return row === undefined ? null : paraEntidade(row);
  }

  async buscarParaLista(ownerId: number, id: number): Promise<LinhaLancamentoLista | null> {
    const res = await this.conexao.query<RowLancamentoLista>(
      `${SQL_LANCAMENTO_LISTA} WHERE l.usuario_id = $1 AND l.id = $2`,
      [ownerId, id],
    );
    const row = res.rows[0];
    return row === undefined ? null : paraLinha(row);
  }

  async atualizar(lancamento: Lancamento): Promise<void> {
    try {
      const res = await this.conexao.query(
        `UPDATE lancamento
            SET conta_id = $1, categoria_id = $2, conta_destino_id = $3, tipo = $4,
                descricao = $5, valor_centavos = $6, data = $7, data_vencimento = $8,
                pago_em = $9, atualizado_em = $10
          WHERE usuario_id = $11 AND id = $12`,
        [
          lancamento.contaId,
          lancamento.categoriaId,
          lancamento.contaDestinoId,
          lancamento.tipo,
          lancamento.descricao,
          lancamento.valor.centavos,
          lancamento.data.toString(),
          lancamento.dataVencimento.toString(),
          lancamento.pagoEm,
          lancamento.atualizadoEm,
          lancamento.usuarioId,
          lancamento.id,
        ],
      );
      if ((res.rowCount ?? 0) === 0) throw new NaoEncontradoError("Lançamento");
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeInsercao(erro);
    }
  }

  async remover(ownerId: number, id: number): Promise<void> {
    const res = await this.conexao.query(
      "DELETE FROM lancamento WHERE usuario_id = $1 AND id = $2 AND pago_em IS NULL",
      [ownerId, id],
    );
    if ((res.rowCount ?? 0) > 0) return;

    const existente = await this.conexao.query<{ pago_em: string | null }>(
      "SELECT pago_em FROM lancamento WHERE usuario_id = $1 AND id = $2",
      [ownerId, id],
    );
    const row = existente.rows[0];
    if (row !== undefined && row.pago_em !== null) {
      throw new LancamentoJaPagoError("Lançamento pago não pode ser excluído");
    }
    throw new NaoEncontradoError("Lançamento");
  }

  async atualizarSerieProximos(
    ownerId: number,
    alvo: Lancamento,
    editado: Lancamento,
  ): Promise<void> {
    if (alvo.serieId === null) {
      await this.atualizar(editado);
      return;
    }
    try {
      await this.conexao.transacao(async (client) => {
        const resAlvo = await client.query(
          `UPDATE lancamento
              SET conta_id = $1, categoria_id = $2, conta_destino_id = $3, tipo = $4,
                  descricao = $5, valor_centavos = $6, data = $7, data_vencimento = $8,
                  atualizado_em = $9
            WHERE usuario_id = $10 AND id = $11 AND pago_em IS NULL`,
          [
            editado.contaId,
            editado.categoriaId,
            editado.contaDestinoId,
            editado.tipo,
            editado.descricao,
            editado.valor.centavos,
            editado.data.toString(),
            editado.dataVencimento.toString(),
            editado.atualizadoEm,
            ownerId,
            alvo.id,
          ],
        );
        if ((resAlvo.rowCount ?? 0) === 0) {
          throw new NaoEncontradoError("Lançamento");
        }

        const parcelaAlvo = alvo.parcelaAtual ?? 0;
        await client.query(
          `UPDATE lancamento
              SET conta_id = $1, categoria_id = $2, conta_destino_id = $3, tipo = $4,
                  descricao = $5, valor_centavos = $6, atualizado_em = $7
            WHERE usuario_id = $8
              AND serie_id = $9
              AND id <> $10
              AND pago_em IS NULL
              AND (parcela_atual >= $11 OR (parcela_atual IS NULL AND COALESCE(data_vencimento, data) >= $12))`,
          [
            editado.contaId,
            editado.categoriaId,
            editado.contaDestinoId,
            editado.tipo,
            editado.descricao,
            editado.valor.centavos,
            editado.atualizadoEm,
            ownerId,
            alvo.serieId,
            alvo.id,
            parcelaAlvo,
            alvo.dataVencimento.toString(),
          ],
        );
      });
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeInsercao(erro);
    }
  }

  async removerSerieProximos(ownerId: number, alvo: Lancamento): Promise<void> {
    if (alvo.serieId === null) {
      await this.remover(ownerId, alvo.id);
      return;
    }
    const parcelaAlvo = alvo.parcelaAtual ?? 0;
    const res = await this.conexao.query(
      `DELETE FROM lancamento
        WHERE usuario_id = $1
          AND serie_id = $2
          AND pago_em IS NULL
          AND (id = $3 OR parcela_atual >= $4 OR (parcela_atual IS NULL AND COALESCE(data_vencimento, data) >= $5))`,
      [ownerId, alvo.serieId, alvo.id, parcelaAlvo, alvo.dataVencimento.toString()],
    );
    if ((res.rowCount ?? 0) === 0) {
      throw new NaoEncontradoError("Lançamento");
    }
  }

  async listar(
    filtro: FiltroLancamentos,
  ): Promise<{ itens: LinhaLancamentoLista[]; total: number }> {
    const direcao = filtro.ordem === "data_asc" ? "ASC" : "DESC";

    if (filtro.incluirItensCartao === true) {
      const where: string[] = ["l.usuario_id = $1"];
      const params: (string | number)[] = [filtro.ownerId];

      if (filtro.status === "pago") where.push("l.pago_em IS NOT NULL");
      if (filtro.status === "pendente") where.push("l.pago_em IS NULL");
      if (filtro.tipo !== undefined) {
        params.push(filtro.tipo);
        where.push(`l.tipo = $${params.length}`);
      }
      if (filtro.competencia !== undefined) {
        const competencia = Competencia.de(filtro.competencia);
        params.push(competencia.inicio().toString());
        where.push(`(${EXPR_DATA_EFETIVA}) >= $${params.length}`);
        params.push(competencia.fim().toString());
        where.push(`(${EXPR_DATA_EFETIVA}) <= $${params.length}`);
      }
      if (filtro.contaId !== undefined) {
        params.push(filtro.contaId);
        where.push(`(l.conta_id = $${params.length} OR l.conta_destino_id = $${params.length})`);
      }

      const clausula = `WHERE ${where.join(" AND ")}`;
      const limitParam = params.length + 1;
      const offsetParam = params.length + 2;
      const linhasRes = await this.conexao.query<RowLancamentoLista & { total_geral: string | number }>(
        `${SQL_LANCAMENTO_LISTA.replace(
          "cat.id AS categoria_id, cat.nome AS categoria_nome",
          "cat.id AS categoria_id, cat.nome AS categoria_nome, COUNT(*) OVER()::int AS total_geral",
        )} ${clausula}
          ORDER BY COALESCE(l.data_vencimento, l.fatura_vencimento, l.data) ${direcao}, l.id ${direcao}
          LIMIT $${limitParam} OFFSET $${offsetParam}`,
        [...params, filtro.pageSize, (filtro.page - 1) * filtro.pageSize],
      );

      let total = Number(linhasRes.rows[0]?.total_geral ?? 0);
      if (linhasRes.rows.length === 0 && filtro.page > 1) {
        const totalRes = await this.conexao.query<{ total: string | number }>(
          `SELECT COUNT(*) AS total FROM lancamento l ${clausula}`,
          params,
        );
        total = Number(totalRes.rows[0]?.total ?? 0);
      }

      return { itens: linhasRes.rows.map(paraLinha), total };
    }

    const whereAgrupado: string[] = ["1 = 1"];
    const params: (string | number)[] = [filtro.ownerId];

    if (filtro.status === "pago") whereAgrupado.push("m.pago_em IS NOT NULL");
    if (filtro.status === "pendente") whereAgrupado.push("m.pago_em IS NULL");
    if (filtro.tipo !== undefined) {
      params.push(filtro.tipo);
      whereAgrupado.push(`m.tipo = $${params.length}`);
    }
    if (filtro.competencia !== undefined) {
      const competencia = Competencia.de(filtro.competencia);
      params.push(competencia.inicio().toString());
      whereAgrupado.push(`m.data_vencimento >= $${params.length}`);
      params.push(competencia.fim().toString());
      whereAgrupado.push(`m.data_vencimento <= $${params.length}`);
    }
    if (filtro.contaId !== undefined) {
      params.push(filtro.contaId);
      whereAgrupado.push(`(m.conta_id = $${params.length} OR m.destino_id = $${params.length})`);
    }

    const cteMovimentos = `
      WITH movimentos AS (
        SELECT l.id::bigint AS id, l.tipo, l.descricao, l.valor_centavos, l.data,
               COALESCE(l.data_vencimento, l.data) AS data_vencimento, l.pago_em,
               l.recorrente, l.parcela_atual, l.parcela_total, l.serie_id,
               c.id AS conta_id, c.nome AS conta_nome,
               cd.id AS destino_id, cd.nome AS destino_nome,
               cat.id AS categoria_id, cat.nome AS categoria_nome,
               NULL::int AS fatura_cartao_id,
               NULL::text AS fatura_cartao_nome,
               NULL::text AS fatura_competencia,
               NULL::int AS fatura_qtd_itens
          FROM lancamento l
          JOIN conta c       ON c.id  = l.conta_id AND c.usuario_id = l.usuario_id
          LEFT JOIN conta cd ON cd.id = l.conta_destino_id AND cd.usuario_id = l.usuario_id
          JOIN categoria cat ON cat.id = l.categoria_id AND cat.usuario_id = l.usuario_id
         WHERE l.usuario_id = $1 AND l.cartao_id IS NULL
        UNION ALL
        SELECT -(l.cartao_id::bigint * 1000000 + CAST(REPLACE(l.fatura_competencia, '-', '') AS BIGINT)) AS id,
               'saida'::text AS tipo,
               ('Fatura ' || ct.nome || ' · ' || l.fatura_competencia) AS descricao,
               SUM(l.valor_centavos)::bigint AS valor_centavos,
               COALESCE(
                 MAX(l.fatura_vencimento),
                 (l.fatura_competencia || '-' || LPAD(
                   EXTRACT(DAY FROM (TO_DATE(l.fatura_competencia || '-01', 'YYYY-MM-DD') + INTERVAL '1 month - 1 day'))::int::text,
                   2,
                   '0'
                 ))
               ) AS data,
               COALESCE(
                 MAX(l.fatura_vencimento),
                 (l.fatura_competencia || '-' || LPAD(
                   EXTRACT(DAY FROM (TO_DATE(l.fatura_competencia || '-01', 'YYYY-MM-DD') + INTERVAL '1 month - 1 day'))::int::text,
                   2,
                   '0'
                 ))
               ) AS data_vencimento,
               CASE WHEN BOOL_AND(l.pago_em IS NOT NULL) THEN MAX(l.pago_em) ELSE NULL END AS pago_em,
               0::int AS recorrente,
               NULL::int AS parcela_atual,
               NULL::int AS parcela_total,
               NULL::text AS serie_id,
               co.id AS conta_id, co.nome AS conta_nome,
               NULL::int AS destino_id, NULL::text AS destino_nome,
               0 AS categoria_id, 'Fatura de cartão'::text AS categoria_nome,
               l.cartao_id AS fatura_cartao_id,
               ct.nome AS fatura_cartao_nome,
               l.fatura_competencia AS fatura_competencia,
               COUNT(*)::int AS fatura_qtd_itens
          FROM lancamento l
          JOIN cartao ct ON ct.id = l.cartao_id AND ct.usuario_id = l.usuario_id
          JOIN conta co  ON co.id = ct.conta_pagamento_id AND co.usuario_id = ct.usuario_id
         WHERE l.usuario_id = $1 AND l.cartao_id IS NOT NULL
         GROUP BY l.cartao_id, l.fatura_competencia, ct.nome, co.id, co.nome
      )`;

    const clausula = `WHERE ${whereAgrupado.join(" AND ")}`;
    const limitParam = params.length + 1;
    const offsetParam = params.length + 2;
    const linhasRes = await this.conexao.query<RowLancamentoLista & { total_geral: string | number }>(
      `${cteMovimentos}
       SELECT *, COUNT(*) OVER()::int AS total_geral FROM movimentos m ${clausula}
        ORDER BY m.data_vencimento ${direcao}, m.id ${direcao}
        LIMIT $${limitParam} OFFSET $${offsetParam}`,
      [...params, filtro.pageSize, (filtro.page - 1) * filtro.pageSize],
    );

    let total = Number(linhasRes.rows[0]?.total_geral ?? 0);
    if (linhasRes.rows.length === 0 && filtro.page > 1) {
      const totalRes = await this.conexao.query<{ total: string | number }>(
        `${cteMovimentos} SELECT COUNT(*) AS total FROM movimentos m ${clausula}`,
        params,
      );
      total = Number(totalRes.rows[0]?.total ?? 0);
    }

    return { itens: linhasRes.rows.map(paraLinha), total };
  }

  async resumo(
    ownerId: number,
    competencia: string,
    hoje: string,
    contaId?: number,
  ): Promise<ResumoDoMes> {
    const comp = Competencia.de(competencia);
    const inicio = comp.inicio().toString();
    const fim = comp.fim().toString();

    const filtroContaSql = contaId !== undefined ? " AND (l.conta_id = $2 OR l.conta_destino_id = $2)" : "";
    const tipoEfetivoSql =
      contaId !== undefined
        ? `CASE
             WHEN l.tipo = 'transferencia' AND l.conta_destino_id = $2 THEN 'entrada'
             WHEN l.tipo = 'transferencia' AND l.conta_id = $2 THEN 'saida'
             ELSE l.tipo
           END`
        : "l.tipo";

    const cteEfetivos = `
      WITH efetivos AS (
        SELECT ${tipoEfetivoSql} AS tipo,
               l.valor_centavos,
               l.pago_em,
               ${EXPR_DATA_EFETIVA} AS data_efetiva
          FROM lancamento l
         WHERE l.usuario_id = $1${filtroContaSql}
      )`;

    const paramsInicial = contaId !== undefined ? [ownerId, contaId] : [ownerId];
    const sqlInicial =
      contaId !== undefined
        ? "SELECT COALESCE(SUM(saldo_inicial_centavos), 0) AS v FROM conta WHERE usuario_id = $1 AND id = $2"
        : "SELECT COALESCE(SUM(saldo_inicial_centavos), 0) AS v FROM conta WHERE usuario_id = $1";

    const paramsDelta = contaId !== undefined ? [ownerId, contaId, fim] : [ownerId, fim];
    const fimParamDelta = contaId !== undefined ? "$3" : "$2";
    const sqlDelta = `
      WITH base_delta AS (
        SELECT ${tipoEfetivoSql} AS tipo,
               l.valor_centavos,
               l.pago_em,
               ${EXPR_DATA_EFETIVA} AS data_efetiva
          FROM lancamento l
         WHERE l.usuario_id = $1${filtroContaSql}
      )
      SELECT COALESCE(SUM(CASE
                WHEN pago_em IS NOT NULL AND tipo = 'entrada' THEN valor_centavos
                WHEN pago_em IS NOT NULL AND tipo = 'saida'   THEN -valor_centavos
                ELSE 0 END), 0) AS disp,
              COALESCE(SUM(CASE
                WHEN (pago_em IS NOT NULL OR data_efetiva <= ${fimParamDelta}) AND tipo = 'entrada' THEN valor_centavos
                WHEN (pago_em IS NOT NULL OR data_efetiva <= ${fimParamDelta}) AND tipo = 'saida'   THEN -valor_centavos
                ELSE 0 END), 0) AS proj
         FROM base_delta`;

    const paramsAgg =
      contaId !== undefined ? [ownerId, contaId, inicio, fim, hoje] : [ownerId, inicio, fim, hoje];
    const pIni = contaId !== undefined ? "$3" : "$2";
    const pFim = contaId !== undefined ? "$4" : "$3";
    const pHoje = contaId !== undefined ? "$5" : "$4";

    const [inicialRes, deltaRes, agregadoRes] = await Promise.all([
      this.conexao.query<{ v: string | number }>(sqlInicial, paramsInicial),
      this.conexao.query<{ disp: string | number; proj: string | number }>(sqlDelta, paramsDelta),
      this.conexao.query<{
        entradas: string | number;
        saidas: string | number;
        pago: string | number;
        pendente: string | number;
        atrasado: string | number;
        qtd_pago: string | number;
        qtd_pendente: string | number;
        qtd_atrasado: string | number;
        desde: string | null;
        total_atrasados_globais: string | number;
      }>(
        `${cteEfetivos}
         SELECT COALESCE(SUM(valor_centavos) FILTER (WHERE tipo = 'entrada' AND data_efetiva >= ${pIni} AND data_efetiva <= ${pFim}), 0) AS entradas,
                COALESCE(SUM(valor_centavos) FILTER (WHERE tipo = 'saida'   AND data_efetiva >= ${pIni} AND data_efetiva <= ${pFim}), 0) AS saidas,
                COALESCE(SUM(valor_centavos) FILTER (WHERE tipo = 'saida'   AND data_efetiva >= ${pIni} AND data_efetiva <= ${pFim} AND pago_em IS NOT NULL), 0) AS pago,
                COALESCE(SUM(valor_centavos) FILTER (WHERE tipo = 'saida'   AND data_efetiva >= ${pIni} AND data_efetiva <= ${pFim} AND pago_em IS NULL), 0) AS pendente,
                COALESCE(SUM(valor_centavos) FILTER (WHERE tipo = 'saida'   AND data_efetiva >= ${pIni} AND data_efetiva <= ${pFim} AND pago_em IS NULL AND data_efetiva < ${pHoje}), 0) AS atrasado,
                COUNT(*) FILTER (WHERE tipo = 'saida' AND data_efetiva >= ${pIni} AND data_efetiva <= ${pFim} AND pago_em IS NOT NULL) AS qtd_pago,
                COUNT(*) FILTER (WHERE tipo = 'saida' AND data_efetiva >= ${pIni} AND data_efetiva <= ${pFim} AND pago_em IS NULL) AS qtd_pendente,
                COUNT(*) FILTER (WHERE tipo = 'saida' AND data_efetiva >= ${pIni} AND data_efetiva <= ${pFim} AND pago_em IS NULL AND data_efetiva < ${pHoje}) AS qtd_atrasado,
                MIN(data_efetiva) FILTER (WHERE pago_em IS NULL AND data_efetiva < ${pHoje}) AS desde,
                COALESCE(SUM(valor_centavos) FILTER (WHERE pago_em IS NULL AND data_efetiva < ${pHoje}), 0) AS total_atrasados_globais
           FROM efetivos`,
        paramsAgg,
      ),
    ]);

    const inicial = Number(inicialRes.rows[0]?.v ?? 0);
    const deltaDisponivel = Number(deltaRes.rows[0]?.disp ?? 0);
    const deltaProjetado = Number(deltaRes.rows[0]?.proj ?? 0);
    const agg = agregadoRes.rows[0]!;
    const entradasCents = Number(agg.entradas);
    const saidasCents = Number(agg.saidas);
    const desdeMes = agg.desde?.slice(0, 7) ?? null;

    return {
      saldo: {
        disponivelCents: inicial + deltaDisponivel,
        projetadoCents: inicial + deltaProjetado,
      },
      entradasCents,
      saidasCents,
      margemCents: entradasCents - saidasCents,
      porStatus: {
        pagoCents: Number(agg.pago),
        pendenteCents: Number(agg.pendente),
        atrasadoCents: Number(agg.atrasado),
        qtdPago: Number(agg.qtd_pago),
        qtdPendente: Number(agg.qtd_pendente),
        qtdAtrasado: Number(agg.qtd_atrasado),
      },
      atrasadosGlobais: { totalCents: Number(agg.total_atrasados_globais), desde: desdeMes },
    };
  }

  async graficos(ownerId: number, competencia: string, contaId?: number): Promise<GraficosDoMes> {
    const deslocarCompetencia = (comp: string, delta: number): string => {
      const [anoStr, mesStr] = comp.split("-");
      const total = Number(anoStr) * 12 + (Number(mesStr) - 1) + delta;
      const ano = Math.floor(total / 12);
      const mes = (total % 12) + 1;
      return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}`;
    };

    const mesesEvolucao = Array.from({ length: 6 }, (_, i) =>
      deslocarCompetencia(competencia, i - 5),
    );
    const mesesFuturos = Array.from({ length: 6 }, (_, i) =>
      deslocarCompetencia(competencia, i + 1),
    );

    const filtroContaEfetivos =
      contaId !== undefined ? " AND (l.conta_id = $4 OR l.conta_destino_id = $4)" : "";
    const tipoEfetivoSql =
      contaId !== undefined
        ? `CASE
             WHEN l.tipo = 'transferencia' AND l.conta_destino_id = $4 THEN 'entrada'
             WHEN l.tipo = 'transferencia' AND l.conta_id = $4 THEN 'saida'
             ELSE l.tipo
           END`
        : "l.tipo";

    const cteEfetivos4 = `
      WITH efetivos AS (
        SELECT ${tipoEfetivoSql} AS tipo,
               l.valor_centavos,
               l.pago_em,
               l.categoria_id,
               ${EXPR_DATA_EFETIVA} AS data_efetiva
          FROM lancamento l
         WHERE l.usuario_id = $1${filtroContaEfetivos}
      )`;

    const filtroContaCat =
      contaId !== undefined ? " AND (l.conta_id = $3 OR l.conta_destino_id = $3)" : "";
    const tipoCatSql =
      contaId !== undefined
        ? `CASE
             WHEN l.tipo = 'transferencia' AND l.conta_destino_id = $3 THEN 'entrada'
             WHEN l.tipo = 'transferencia' AND l.conta_id = $3 THEN 'saida'
             ELSE l.tipo
           END`
        : "l.tipo";

    const paramsEvo =
      contaId !== undefined
        ? [ownerId, mesesEvolucao[0]!, mesesEvolucao[5]!, contaId]
        : [ownerId, mesesEvolucao[0]!, mesesEvolucao[5]!];
    const paramsCat = contaId !== undefined ? [ownerId, competencia, contaId] : [ownerId, competencia];
    const paramsPend =
      contaId !== undefined
        ? [ownerId, mesesFuturos[0]!, mesesFuturos[5]!, contaId]
        : [ownerId, mesesFuturos[0]!, mesesFuturos[5]!];
    const paramsFut =
      contaId !== undefined
        ? [ownerId, mesesFuturos[0]!, mesesFuturos[5]!, contaId]
        : [ownerId, mesesFuturos[0]!, mesesFuturos[5]!];
    const paramsParc = contaId !== undefined ? [ownerId, contaId] : [ownerId];

    const [evoRes, catRes, pendRes, faturasFutRes, parcRes] = await Promise.all([
      this.conexao.query<{
        comp: string;
        entradas: string | number;
        saidas: string | number;
      }>(
        `${cteEfetivos4}
         SELECT SUBSTRING(data_efetiva, 1, 7) AS comp,
                COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor_centavos ELSE 0 END), 0) AS entradas,
                COALESCE(SUM(CASE WHEN tipo = 'saida'   THEN valor_centavos ELSE 0 END), 0) AS saidas
           FROM efetivos
          WHERE SUBSTRING(data_efetiva, 1, 7) >= $2 AND SUBSTRING(data_efetiva, 1, 7) <= $3
          GROUP BY comp`,
        paramsEvo,
      ),
      this.conexao.query<{
        categoria_id: string | number;
        categoria_nome: string;
        total: string | number;
      }>(
        `WITH efetivos AS (
           SELECT ${tipoCatSql} AS tipo,
                  l.valor_centavos,
                  l.categoria_id,
                  ${EXPR_DATA_EFETIVA} AS data_efetiva
             FROM lancamento l
            WHERE l.usuario_id = $1${filtroContaCat}
         )
         SELECT c.id AS categoria_id,
                c.nome AS categoria_nome,
                COALESCE(SUM(e.valor_centavos), 0) AS total
           FROM efetivos e
           JOIN categoria c ON c.id = e.categoria_id AND c.usuario_id = $1
          WHERE e.tipo = 'saida' AND SUBSTRING(e.data_efetiva, 1, 7) = $2
          GROUP BY c.id, c.nome
          ORDER BY total DESC, c.nome ASC`,
        paramsCat,
      ),
      this.conexao.query<{
        comp: string;
        total: string | number;
      }>(
        `${cteEfetivos4}
         SELECT SUBSTRING(data_efetiva, 1, 7) AS comp,
                COALESCE(SUM(valor_centavos), 0) AS total
           FROM efetivos
          WHERE tipo = 'saida'
            AND pago_em IS NULL
            AND SUBSTRING(data_efetiva, 1, 7) >= $2
            AND SUBSTRING(data_efetiva, 1, 7) <= $3
          GROUP BY comp`,
        paramsPend,
      ),
      this.conexao.query<{
        cartao_id: string | number;
        fatura_competencia: string;
      }>(
        `SELECT DISTINCT cartao_id, fatura_competencia
           FROM lancamento
          WHERE usuario_id = $1
            AND cartao_id IS NOT NULL
            AND fatura_competencia >= $2
            AND fatura_competencia <= $3${contaId !== undefined ? " AND conta_id = $4" : ""}`,
        paramsFut,
      ),
      this.conexao.query<{
        cartao_id: string | number;
        fatura_competencia: string;
        valor_centavos: string | number;
        parcela_atual: number;
        parcela_total: number;
      }>(
        `SELECT DISTINCT ON (cartao_id, data, LOWER(descricao), valor_centavos, parcela_total)
                cartao_id,
                fatura_competencia,
                valor_centavos,
                parcela_atual,
                parcela_total
           FROM lancamento
          WHERE usuario_id = $1
            AND cartao_id IS NOT NULL
            AND fatura_competencia IS NOT NULL
            AND parcela_atual IS NOT NULL
            AND parcela_total IS NOT NULL
            AND parcela_atual < parcela_total${contaId !== undefined ? " AND conta_id = $2" : ""}
          ORDER BY cartao_id, data, LOWER(descricao), valor_centavos, parcela_total, parcela_atual DESC`,
        paramsParc,
      ),
    ]);

    const evoPorComp = new Map(
      evoRes.rows.map((r) => [
        r.comp,
        { entradasCents: Number(r.entradas), saidasCents: Number(r.saidas) },
      ]),
    );
    const evolucaoMensal = mesesEvolucao.map((comp) => {
      const dado = evoPorComp.get(comp) ?? { entradasCents: 0, saidasCents: 0 };
      return {
        competencia: comp,
        entradasCents: dado.entradasCents,
        saidasCents: dado.saidasCents,
        margemCents: dado.entradasCents - dado.saidasCents,
      };
    });

    const totalCategorias = catRes.rows.reduce((s, r) => s + Number(r.total), 0);
    const gastosPorCategoria = catRes.rows.map((r) => {
      const totalCents = Number(r.total);
      return {
        categoriaId: Number(r.categoria_id),
        categoriaNome: r.categoria_nome,
        totalCents,
        percentual:
          totalCategorias > 0 ? Math.round((totalCents / totalCategorias) * 1000) / 10 : 0,
      };
    });

    const pendPorComp = new Map(pendRes.rows.map((r) => [r.comp, Number(r.total)]));
    const faturasExistentes = new Set(
      faturasFutRes.rows.map((r) => `${Number(r.cartao_id)}|${r.fatura_competencia}`),
    );
    const setFuturos = new Set(mesesFuturos);
    const parcelasPorComp = new Map<string, { cents: number; qtd: number }>();

    for (const row of parcRes.rows) {
      const restantes = Number(row.parcela_total) - Number(row.parcela_atual);
      const cartaoId = Number(row.cartao_id);
      const valor = Number(row.valor_centavos);
      for (let offset = 1; offset <= restantes; offset += 1) {
        const compFutura = deslocarCompetencia(row.fatura_competencia, offset);
        if (!setFuturos.has(compFutura)) continue;
        if (faturasExistentes.has(`${cartaoId}|${compFutura}`)) continue;
        const atual = parcelasPorComp.get(compFutura) ?? { cents: 0, qtd: 0 };
        atual.cents += valor;
        atual.qtd += 1;
        parcelasPorComp.set(compFutura, atual);
      }
    }

    const comprometimentoFuturo = mesesFuturos.map((comp) => {
      const parcelas = parcelasPorComp.get(comp) ?? { cents: 0, qtd: 0 };
      const pendentesLancadosCents = pendPorComp.get(comp) ?? 0;
      return {
        competencia: comp,
        parcelasCartaoCents: parcelas.cents,
        pendentesLancadosCents,
        totalCents: parcelas.cents + pendentesLancadosCents,
        qtdParcelas: parcelas.qtd,
      };
    });

    return {
      competencia,
      evolucaoMensal,
      gastosPorCategoria,
      comprometimentoFuturo,
    };
  }
}

/* ---------- contas ---------- */

const montarSqlContaSaldos = (fimMesParam?: string) => {
  const condicaoProjetado = fimMesParam
    ? `(l.pago_em IS NOT NULL OR (${EXPR_DATA_EFETIVA}) <= ${fimMesParam})`
    : "TRUE";
  return `
SELECT c.id, c.usuario_id, c.nome, c.tipo, c.saldo_inicial_centavos, c.principal, c.criado_em, c.atualizado_em,
       c.saldo_inicial_centavos + COALESCE(SUM(
         CASE WHEN l.pago_em IS NOT NULL THEN
           CASE l.tipo
             WHEN 'entrada' THEN l.valor_centavos
             WHEN 'saida'  THEN -l.valor_centavos
             WHEN 'transferencia' THEN
               CASE WHEN l.conta_destino_id = c.id THEN l.valor_centavos ELSE -l.valor_centavos END
           END
         END), 0) AS disponivel_centavos,
       c.saldo_inicial_centavos + COALESCE(SUM(
         CASE WHEN ${condicaoProjetado} THEN
           CASE l.tipo
             WHEN 'entrada' THEN l.valor_centavos
             WHEN 'saida'  THEN -l.valor_centavos
             WHEN 'transferencia' THEN
               CASE WHEN l.conta_destino_id = c.id THEN l.valor_centavos ELSE -l.valor_centavos END
           END
         END), 0) AS projetado_centavos
  FROM conta c
  LEFT JOIN lancamento l
    ON (l.conta_id = c.id OR l.conta_destino_id = c.id)
   AND l.usuario_id = c.usuario_id`;
};

export class ContaRepositorioPostgres implements ContaRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async inserir(conta: Conta): Promise<number> {
    try {
      return await this.conexao.transacao(async (client) => {
        if (conta.principal) {
          await client.query(
            "UPDATE conta SET principal = FALSE WHERE usuario_id = $1 AND principal = TRUE",
            [conta.usuarioId],
          );
        }
        const res = await client.query<{ id: number }>(
          `INSERT INTO conta (usuario_id, nome, tipo, saldo_inicial_centavos, principal, criado_em, atualizado_em)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [
            conta.usuarioId,
            conta.nome,
            conta.tipo,
            conta.saldoInicial.centavos,
            conta.principal,
            conta.criadoEm,
            conta.atualizadoEm,
          ],
        );
        return Number(res.rows[0]!.id);
      });
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscar(ownerId: number, id: number, fimMesAtual?: string): Promise<ContaComSaldos | null> {
    const params: (string | number)[] = [ownerId, id];
    const sql = fimMesAtual
      ? `${montarSqlContaSaldos("$3")} WHERE c.usuario_id = $1 AND c.id = $2 GROUP BY c.id`
      : `${montarSqlContaSaldos()} WHERE c.usuario_id = $1 AND c.id = $2 GROUP BY c.id`;
    if (fimMesAtual) params.push(fimMesAtual);
    const res = await this.conexao.query<RowConta>(sql, params);
    const row = res.rows[0];
    return row === undefined ? null : paraContaComSaldos(row);
  }

  async atualizar(conta: Conta): Promise<void> {
    try {
      await this.conexao.transacao(async (client) => {
        if (conta.principal) {
          await client.query(
            "UPDATE conta SET principal = FALSE WHERE usuario_id = $1 AND principal = TRUE AND id <> $2",
            [conta.usuarioId, conta.id],
          );
        }
        const res = await client.query(
          `UPDATE conta SET nome = $1, tipo = $2, saldo_inicial_centavos = $3, principal = $4, atualizado_em = $5
            WHERE usuario_id = $6 AND id = $7`,
          [
            conta.nome,
            conta.tipo,
            conta.saldoInicial.centavos,
            conta.principal,
            conta.atualizadoEm,
            conta.usuarioId,
            conta.id,
          ],
        );
        if ((res.rowCount ?? 0) === 0) throw new NaoEncontradoError("Conta");
      });
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeInsercao(erro);
    }
  }

  async remover(ownerId: number, id: number): Promise<void> {
    try {
      const res = await this.conexao.query(
        "DELETE FROM conta WHERE usuario_id = $1 AND id = $2",
        [ownerId, id],
      );
      if ((res.rowCount ?? 0) === 0) throw new NaoEncontradoError("Conta");
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeExclusao(erro, "Conta");
    }
  }

  async listar(
    ownerId: number,
    paginacao: Paginacao,
    fimMesAtual?: string,
  ): Promise<{ itens: ContaComSaldos[]; total: number }> {
    const totalRes = await this.conexao.query<{ total: string | number }>(
      "SELECT COUNT(*) AS total FROM conta WHERE usuario_id = $1",
      [ownerId],
    );
    const total = Number(totalRes.rows[0]?.total ?? 0);

    const params: (string | number)[] = [
      ownerId,
      paginacao.pageSize,
      (paginacao.page - 1) * paginacao.pageSize,
    ];
    const sql = fimMesAtual
      ? `${montarSqlContaSaldos("$4")} WHERE c.usuario_id = $1 GROUP BY c.id
        ORDER BY c.principal DESC, c.id ASC LIMIT $2 OFFSET $3`
      : `${montarSqlContaSaldos()} WHERE c.usuario_id = $1 GROUP BY c.id
        ORDER BY c.principal DESC, c.id ASC LIMIT $2 OFFSET $3`;
    if (fimMesAtual) params.push(fimMesAtual);

    const linhasRes = await this.conexao.query<RowConta>(sql, params);

    return { itens: linhasRes.rows.map(paraContaComSaldos), total };
  }

  async extrato(filtro: FiltroExtratoConta): Promise<DadosExtratoContaBruto | null> {
    const conta = await this.buscar(filtro.ownerId, filtro.contaId);
    if (conta === null) return null;

    const filtroStatus =
      filtro.status === "pago"
        ? " AND m.pago_em IS NOT NULL"
        : filtro.status === "pendente"
          ? " AND m.pago_em IS NULL"
          : "";

    const cteMovimentos = `
      WITH movimentos_conta AS (
        SELECT l.id::bigint AS id,
               l.data,
               (${EXPR_DATA_EFETIVA}) AS data_efetiva,
               l.data_vencimento,
               l.tipo,
               l.descricao,
               cat.nome AS categoria_nome,
               l.pago_em,
               l.valor_centavos::bigint AS valor_centavos,
               (CASE l.tipo
                  WHEN 'entrada' THEN l.valor_centavos
                  WHEN 'saida' THEN -l.valor_centavos
                  WHEN 'transferencia' THEN
                    CASE WHEN l.conta_destino_id = $2 THEN l.valor_centavos ELSE -l.valor_centavos END
                  ELSE 0
                END)::bigint AS valor_assinado_centavos,
               CASE
                 WHEN l.tipo = 'transferencia' THEN
                   CASE WHEN l.conta_destino_id = $2 THEN co.nome ELSE cd.nome END
                 ELSE NULL
               END AS conta_contraparte_nome,
               l.recorrente,
               l.parcela_atual,
               l.parcela_total,
               NULL::int AS fatura_cartao_id,
               NULL::text AS fatura_cartao_nome,
               NULL::text AS fatura_competencia,
               NULL::int AS fatura_qtd_itens
          FROM lancamento l
          JOIN categoria cat ON cat.id = l.categoria_id AND cat.usuario_id = l.usuario_id
          JOIN conta co      ON co.id  = l.conta_id     AND co.usuario_id  = l.usuario_id
          LEFT JOIN conta cd ON cd.id  = l.conta_destino_id AND cd.usuario_id = l.usuario_id
         WHERE l.usuario_id = $1
           AND l.cartao_id IS NULL
           AND (l.conta_id = $2 OR l.conta_destino_id = $2)
        UNION ALL
        SELECT -(l.cartao_id::bigint * 1000000 + CAST(REPLACE(l.fatura_competencia, '-', '') AS BIGINT)) AS id,
               COALESCE(
                 MAX(l.fatura_vencimento),
                 (l.fatura_competencia || '-' || LPAD(
                   EXTRACT(DAY FROM (TO_DATE(l.fatura_competencia || '-01', 'YYYY-MM-DD') + INTERVAL '1 month - 1 day'))::int::text,
                   2,
                   '0'
                 ))
               ) AS data,
               CASE
                 WHEN BOOL_AND(l.pago_em IS NOT NULL) THEN SUBSTRING(MAX(l.pago_em), 1, 10)
                 ELSE COALESCE(
                   MAX(l.fatura_vencimento),
                   (l.fatura_competencia || '-' || LPAD(
                     EXTRACT(DAY FROM (TO_DATE(l.fatura_competencia || '-01', 'YYYY-MM-DD') + INTERVAL '1 month - 1 day'))::int::text,
                     2,
                     '0'
                   ))
                 )
               END AS data_efetiva,
               COALESCE(
                 MAX(l.fatura_vencimento),
                 (l.fatura_competencia || '-' || LPAD(
                   EXTRACT(DAY FROM (TO_DATE(l.fatura_competencia || '-01', 'YYYY-MM-DD') + INTERVAL '1 month - 1 day'))::int::text,
                   2,
                   '0'
                 ))
               ) AS data_vencimento,
               'saida'::text AS tipo,
               ('Fatura ' || ct.nome || ' · ' || l.fatura_competencia) AS descricao,
               'Fatura de cartão'::text AS categoria_nome,
               CASE WHEN BOOL_AND(l.pago_em IS NOT NULL) THEN MAX(l.pago_em) ELSE NULL END AS pago_em,
               SUM(l.valor_centavos)::bigint AS valor_centavos,
               (-SUM(l.valor_centavos))::bigint AS valor_assinado_centavos,
               NULL::text AS conta_contraparte_nome,
               0::int AS recorrente,
               NULL::int AS parcela_atual,
               NULL::int AS parcela_total,
               l.cartao_id AS fatura_cartao_id,
               ct.nome AS fatura_cartao_nome,
               l.fatura_competencia AS fatura_competencia,
               COUNT(*)::int AS fatura_qtd_itens
          FROM lancamento l
          JOIN cartao ct ON ct.id = l.cartao_id AND ct.usuario_id = l.usuario_id
         WHERE l.usuario_id = $1
           AND l.cartao_id IS NOT NULL
           AND l.conta_id = $2
         GROUP BY l.cartao_id, l.fatura_competencia, ct.nome
      )`;

    const anteriorRes = await this.conexao.query<{ delta: string | number }>(
      `${cteMovimentos}
       SELECT COALESCE(SUM(m.valor_assinado_centavos), 0) AS delta
         FROM movimentos_conta m
        WHERE m.data_efetiva < $3${filtroStatus}`,
      [filtro.ownerId, filtro.contaId, filtro.dataInicio],
    );

    const saldoAnteriorCents =
      conta.conta.saldoInicial.centavos + Number(anteriorRes.rows[0]?.delta ?? 0);

    const params: (string | number)[] = [
      filtro.ownerId,
      filtro.contaId,
      filtro.dataInicio,
      filtro.dataFim,
    ];
    let filtroTipo = "";
    if (filtro.tipo !== undefined) {
      params.push(filtro.tipo);
      filtroTipo = ` AND m.tipo = $${params.length}`;
    }

    interface RowMovimentoExtrato {
      id: string | number;
      data: string;
      data_efetiva: string;
      data_vencimento: string | null;
      tipo: TipoLancamento;
      descricao: string;
      categoria_nome: string;
      pago_em: string | null;
      valor_centavos: string | number;
      valor_assinado_centavos: string | number;
      conta_contraparte_nome: string | null;
      recorrente: number;
      parcela_atual: number | null;
      parcela_total: number | null;
      fatura_cartao_id: number | null;
      fatura_cartao_nome: string | null;
      fatura_competencia: string | null;
      fatura_qtd_itens: number | null;
    }

    const movRes = await this.conexao.query<RowMovimentoExtrato>(
      `${cteMovimentos}
       SELECT m.*
         FROM movimentos_conta m
        WHERE m.data_efetiva >= $3
          AND m.data_efetiva <= $4${filtroStatus}${filtroTipo}
        ORDER BY m.data_efetiva ASC, m.id ASC`,
      params,
    );

    const movimentos: LinhaMovimentoExtratoBruta[] = movRes.rows.map((r) => ({
      id: Number(r.id),
      data: r.data,
      dataEfetiva: r.data_efetiva,
      dataVencimento: r.data_vencimento,
      tipo: r.tipo,
      descricao: r.descricao,
      categoriaNome: r.categoria_nome,
      status: r.pago_em === null ? "pendente" : "pago",
      pagoEm: r.pago_em,
      valorCents: Number(r.valor_centavos),
      valorAssinadoCents: Number(r.valor_assinado_centavos),
      contaContraparteNome: r.conta_contraparte_nome,
      recorrente: r.recorrente === 1,
      parcelaAtual: r.parcela_atual,
      parcelaTotal: r.parcela_total,
      faturaAgrupada:
        r.fatura_cartao_id !== null &&
        r.fatura_cartao_nome !== null &&
        r.fatura_competencia !== null &&
        r.fatura_qtd_itens !== null
          ? {
              cartaoId: Number(r.fatura_cartao_id),
              cartaoNome: r.fatura_cartao_nome,
              competencia: r.fatura_competencia,
              quantidadeItens: Number(r.fatura_qtd_itens),
            }
          : null,
    }));

    return {
      conta,
      saldoAnteriorCents,
      movimentos,
    };
  }

  async chavesDedupExistentes(ownerId: number, chaves: string[]): Promise<Set<string>> {
    if (chaves.length === 0) return new Set();
    const res = await this.conexao.query<{ chave_dedup: string }>(
      `SELECT chave_dedup FROM lancamento
        WHERE usuario_id = $1 AND chave_dedup = ANY($2::text[])`,
      [ownerId, chaves],
    );
    return new Set(res.rows.map((r) => r.chave_dedup));
  }

  async listarCandidatosConciliacao(
    ownerId: number,
    contaId: number,
    dataInicio: string,
    dataFim: string,
  ): Promise<CandidatosConciliacaoExtrato> {
    const deslocarDias = (iso: string, dias: number): string => {
      const dt = new Date(`${iso}T12:00:00Z`);
      dt.setUTCDate(dt.getUTCDate() + dias);
      return dt.toISOString().slice(0, 10);
    };
    const inicioJanela = deslocarDias(dataInicio, -5);
    const fimJanela = deslocarDias(dataFim, 5);

    const [lancRes, fatRes] = await Promise.all([
      this.conexao.query<{
        id: string | number;
        tipo: "entrada" | "saida";
        descricao: string;
        valor_centavos: string | number;
        data: string;
        data_vencimento: string | null;
        pago_em: string | null;
        chave_dedup: string | null;
      }>(
        `SELECT id, tipo, descricao, valor_centavos, data, data_vencimento, pago_em, chave_dedup
           FROM lancamento
          WHERE usuario_id = $1
            AND conta_id = $2
            AND cartao_id IS NULL
            AND tipo IN ('entrada', 'saida')
            AND data >= $3
            AND data <= $4
          ORDER BY data ASC, id ASC`,
        [ownerId, contaId, inicioJanela, fimJanela],
      ),
      this.conexao.query<{
        cartao_id: string | number;
        cartao_nome: string;
        fatura_competencia: string;
        total_cents: string | number;
        paga: boolean;
        data_vencimento: string | null;
        pago_em: string | null;
      }>(
        `SELECT l.cartao_id,
                ct.nome AS cartao_nome,
                l.fatura_competencia,
                SUM(l.valor_centavos)::bigint AS total_cents,
                BOOL_AND(l.pago_em IS NOT NULL) AS paga,
                MAX(l.fatura_vencimento) AS data_vencimento,
                MAX(l.pago_em) AS pago_em
           FROM lancamento l
           JOIN cartao ct ON ct.id = l.cartao_id AND ct.usuario_id = l.usuario_id
          WHERE l.usuario_id = $1
            AND l.conta_id = $2
            AND l.cartao_id IS NOT NULL
          GROUP BY l.cartao_id, ct.nome, l.fatura_competencia`,
        [ownerId, contaId],
      ),
    ]);

    return {
      lancamentos: lancRes.rows.map((r) => ({
        id: Number(r.id),
        tipo: r.tipo,
        descricao: r.descricao,
        valorCents: Number(r.valor_centavos),
        data: r.data,
        dataVencimento: r.data_vencimento,
        pagoEm: r.pago_em,
        chaveDedup: r.chave_dedup,
      })),
      faturas: fatRes.rows.map((r) => ({
        cartaoId: Number(r.cartao_id),
        cartaoNome: r.cartao_nome,
        competencia: r.fatura_competencia,
        totalCents: Number(r.total_cents),
        paga: Boolean(r.paga),
        dataVencimento: r.data_vencimento,
        pagoEm: r.pago_em,
      })),
    };
  }

  async confirmarImportacaoExtrato(dados: {
    ownerId: number;
    contaId: number;
    arquivoHash: string;
    arquivoNome: string;
    fonte: "ofx" | "csv" | "xlsx";
    jaPago: boolean;
    agoraIso: string;
    itens: ReadonlyArray<{
      chaveDedup: string;
      data: string;
      tipo: "entrada" | "saida";
      descricao: string;
      valorCents: number;
      categoriaId: number;
      conciliarComId?: number;
    }>;
  }): Promise<ResultadoImportacaoExtrato> {
    return this.conexao.transacao(async (client) => {
      let maxData: string | null = null;
      for (const item of dados.itens) {
        if (maxData === null || item.data > maxData) {
          maxData = item.data;
        }
      }
      const competencia = maxData ? maxData.slice(0, 7) : null;

      const impRes = await client.query<{ id: number }>(
        `INSERT INTO importacao
           (usuario_id, conta_id, competencia, fonte, arquivo_hash, arquivo_nome, linhas_total, linhas_novas, criado_em, processado_em)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, $8)
         RETURNING id`,
        [
          dados.ownerId,
          dados.contaId,
          competencia,
          `extrato_${dados.fonte}`,
          dados.arquivoHash,
          dados.arquivoNome,
          dados.itens.length,
          dados.agoraIso,
        ],
      );
      const importacaoId = Number(impRes.rows[0]!.id);

      let importados = 0;
      let conciliados = 0;
      let ignoradosDuplicados = 0;
      let totalEntradasCents = 0;
      let totalSaidasCents = 0;

      for (const item of dados.itens) {
        const pagoEm = dados.jaPago ? `${item.data}T12:00:00.000Z` : null;

        if (item.conciliarComId !== undefined) {
          const upd = await client.query<{ id: number }>(
            `UPDATE lancamento
                SET chave_dedup = COALESCE(chave_dedup, $1),
                    pago_em = COALESCE(pago_em, $2),
                    atualizado_em = $3
              WHERE id = $4
                AND usuario_id = $5
                AND conta_id = $6
                AND cartao_id IS NULL
              RETURNING id`,
            [
              item.chaveDedup,
              pagoEm,
              dados.agoraIso,
              item.conciliarComId,
              dados.ownerId,
              dados.contaId,
            ],
          );
          if ((upd.rowCount ?? 0) > 0) {
            conciliados += 1;
          } else {
            ignoradosDuplicados += 1;
          }
          continue;
        }

        const ins = await client.query<{ id: number }>(
          `INSERT INTO lancamento
             (usuario_id, conta_id, categoria_id, conta_destino_id, tipo, descricao,
              valor_centavos, data, data_vencimento, pago_em, recorrente, parcela_atual,
              parcela_total, serie_id, fonte, importacao_id, chave_dedup, criado_em, atualizado_em)
           VALUES ($1, $2, $3, NULL, $4, $5, $6, $7, $7, $8, 0, NULL, NULL, NULL, $9, $10, $11, $12, $12)
           ON CONFLICT (usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL DO NOTHING
           RETURNING id`,
          [
            dados.ownerId,
            dados.contaId,
            item.categoriaId,
            item.tipo,
            item.descricao.trim(),
            item.valorCents,
            item.data,
            pagoEm,
            `extrato_${dados.fonte}`,
            importacaoId,
            item.chaveDedup,
            dados.agoraIso,
          ],
        );

        if ((ins.rowCount ?? 0) > 0) {
          importados += 1;
          if (item.tipo === "entrada") totalEntradasCents += item.valorCents;
          else totalSaidasCents += item.valorCents;
        } else {
          ignoradosDuplicados += 1;
        }
      }

      await client.query("UPDATE importacao SET linhas_novas = $1 WHERE id = $2", [
        importados,
        importacaoId,
      ]);

      return {
        importados,
        conciliados,
        ignoradosDuplicados,
        totalEntradasCents,
        totalSaidasCents,
      };
    });
  }
}

/* ---------- categorias ---------- */

export class CategoriaRepositorioPostgres implements CategoriaRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async inserir(categoria: Categoria): Promise<number> {
    try {
      const res = await this.conexao.query<{ id: number }>(
        `INSERT INTO categoria (usuario_id, nome, padrao, criado_em, atualizado_em)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          categoria.usuarioId,
          categoria.nome,
          categoria.padrao ? 1 : 0,
          categoria.criadoEm,
          categoria.atualizadoEm,
        ],
      );
      return Number(res.rows[0]!.id);
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscar(ownerId: number, id: number): Promise<Categoria | null> {
    const res = await this.conexao.query<RowCategoria>(
      "SELECT * FROM categoria WHERE usuario_id = $1 AND id = $2",
      [ownerId, id],
    );
    const row = res.rows[0];
    if (row === undefined) return null;
    return Categoria.restaurar(
      Number(row.id),
      Number(row.usuario_id),
      row.nome,
      Number(row.padrao) === 1,
      row.criado_em,
      row.atualizado_em,
    );
  }

  async atualizar(categoria: Categoria): Promise<void> {
    try {
      const res = await this.conexao.query(
        "UPDATE categoria SET nome = $1, atualizado_em = $2 WHERE usuario_id = $3 AND id = $4",
        [categoria.nome, categoria.atualizadoEm, categoria.usuarioId, categoria.id],
      );
      if ((res.rowCount ?? 0) === 0) throw new NaoEncontradoError("Categoria");
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeInsercao(erro);
    }
  }

  async remover(ownerId: number, id: number): Promise<void> {
    try {
      const res = await this.conexao.query(
        "DELETE FROM categoria WHERE usuario_id = $1 AND id = $2",
        [ownerId, id],
      );
      if ((res.rowCount ?? 0) === 0) throw new NaoEncontradoError("Categoria");
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeExclusao(erro, "Categoria");
    }
  }

  async listar(
    ownerId: number,
    paginacao: Paginacao,
  ): Promise<{ itens: Categoria[]; total: number }> {
    const totalRes = await this.conexao.query<{ total: string | number }>(
      "SELECT COUNT(*) AS total FROM categoria WHERE usuario_id = $1",
      [ownerId],
    );
    const total = Number(totalRes.rows[0]?.total ?? 0);

    const linhasRes = await this.conexao.query<RowCategoria>(
      `SELECT * FROM categoria WHERE usuario_id = $1
        ORDER BY id ASC LIMIT $2 OFFSET $3`,
      [ownerId, paginacao.pageSize, (paginacao.page - 1) * paginacao.pageSize],
    );

    return {
      itens: linhasRes.rows.map((row) =>
        Categoria.restaurar(
          Number(row.id),
          Number(row.usuario_id),
          row.nome,
          Number(row.padrao) === 1,
          row.criado_em,
          row.atualizado_em,
        ),
      ),
      total,
    };
  }
}

/* ---------- healthz ---------- */

export class SaudacaoPostgres implements SaudacaoRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async pronto(): Promise<{ db: "up" | "down" }> {
    try {
      const res = await this.conexao.query<{ ok: number }>("SELECT 1 AS ok");
      return Number(res.rows[0]?.ok) === 1 ? { db: "up" } : { db: "down" };
    } catch {
      return { db: "down" };
    }
  }
}

/* ---------- cartões de crédito + faturas + importação ---------- */

export interface RowCartao {
  id: number;
  usuario_id: number;
  conta_pagamento_id: number;
  conta_pagamento_nome: string;
  nome: string;
  bandeira: BandeiraCartao;
  ultimos_digitos: string;
  limite_centavos: string | number;
  dia_fechamento: number;
  criado_em: string;
  atualizado_em: string;
  limite_utilizado_centavos: string | number;
  pend_comp: string | null;
  pend_vencimento: string | null;
  pend_total_centavos: string | number | null;
  pend_pendente_centavos: string | number | null;
  ult_paga_comp: string | null;
}

interface RowItemFatura extends RowLancamentoLista {
  parcela_atual: number | null;
  parcela_total: number | null;
  fatura_vencimento: string | null;
  cartao_tipo: string | null;
  cartao_final: string | null;
}

export function somarUmMes(comp: string): string {
  const [anoStr, mesStr] = comp.split("-");
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  return mes === 12
    ? `${String(ano + 1).padStart(4, "0")}-01`
    : `${String(ano).padStart(4, "0")}-${String(mes + 1).padStart(2, "0")}`;
}

function subtrairUmMes(comp: string): string {
  const [anoStr, mesStr] = comp.split("-");
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  return mes === 1
    ? `${String(ano - 1).padStart(4, "0")}-12`
    : `${String(ano).padStart(4, "0")}-${String(mes - 1).padStart(2, "0")}`;
}

export function competenciaCalendario(hoje: string, diaFechamento: number): string {
  const compAtual = hoje.slice(0, 7);
  const diaHoje = Number(hoje.slice(8, 10));
  return diaHoje > diaFechamento ? somarUmMes(compAtual) : compAtual;
}

/**
 * Última competência de fatura já fechada: o mês atual quando hoje já alcançou
 * o dia de fechamento (`diaHoje >= diaFechamento`), senão o mês anterior.
 */
export function competenciaUltimaFechada(hoje: string, diaFechamento: number): string {
  const compAtual = hoje.slice(0, 7);
  const diaHoje = Number(hoje.slice(8, 10));
  return diaHoje >= diaFechamento ? compAtual : subtrairUmMes(compAtual);
}

const SQL_CARTAO_BASE = `
SELECT ct.id, ct.usuario_id, ct.conta_pagamento_id, co.nome AS conta_pagamento_nome,
       ct.nome, ct.bandeira, ct.ultimos_digitos, ct.limite_centavos,
       ct.dia_fechamento, ct.criado_em, ct.atualizado_em,
       COALESCE((
         SELECT SUM(l.valor_centavos)
           FROM lancamento l
          WHERE l.cartao_id = ct.id AND l.usuario_id = ct.usuario_id AND l.pago_em IS NULL
       ), 0) AS limite_utilizado_centavos,
       pend.fatura_competencia AS pend_comp,
       pend.fatura_vencimento AS pend_vencimento,
       pend.total_centavos AS pend_total_centavos,
       pend.pendente_centavos AS pend_pendente_centavos,
       ult_paga.fatura_competencia AS ult_paga_comp
  FROM cartao ct
  JOIN conta co ON co.id = ct.conta_pagamento_id AND co.usuario_id = ct.usuario_id
  LEFT JOIN LATERAL (
    SELECT l.fatura_competencia,
           MAX(l.fatura_vencimento) AS fatura_vencimento,
           SUM(l.valor_centavos)::bigint AS total_centavos,
           SUM(CASE WHEN l.pago_em IS NULL THEN l.valor_centavos ELSE 0 END)::bigint AS pendente_centavos
      FROM lancamento l
     WHERE l.cartao_id = ct.id AND l.usuario_id = ct.usuario_id
     GROUP BY l.fatura_competencia
     HAVING SUM(CASE WHEN l.pago_em IS NULL THEN l.valor_centavos ELSE 0 END) > 0
     ORDER BY l.fatura_competencia ASC
     LIMIT 1
  ) pend ON true
  LEFT JOIN LATERAL (
    SELECT l.fatura_competencia
      FROM lancamento l
     WHERE l.cartao_id = ct.id AND l.usuario_id = ct.usuario_id
     GROUP BY l.fatura_competencia
     HAVING BOOL_AND(l.pago_em IS NOT NULL)
     ORDER BY l.fatura_competencia DESC
     LIMIT 1
  ) ult_paga ON true`;

export const paraCartaoComResumo = (
  row: RowCartao,
  hoje: string,
): CartaoComResumo => {
  const limiteCents = Number(row.limite_centavos);
  const limiteUtilizadoCents = Number(row.limite_utilizado_centavos);
  const diaFechamento = Number(row.dia_fechamento);
  const compCal = competenciaCalendario(hoje, diaFechamento);

  let faturaAtualCompetencia: string | null = compCal;
  let faturaAtualCents = 0;
  let faturaAtualPendenteCents = 0;
  let faturaAtualStatus: CartaoComResumo["faturaAtualStatus"] = "vazia";

  if (row.pend_comp !== null) {
    faturaAtualCompetencia = row.pend_comp;
    faturaAtualCents = Number(row.pend_total_centavos ?? 0);
    faturaAtualPendenteCents = Number(row.pend_pendente_centavos ?? 0);
    const dataFechamento = calcularDataFechamento(
      row.pend_comp,
      diaFechamento,
      row.pend_vencimento,
    );
    faturaAtualStatus = hoje > dataFechamento ? "fechada" : "aberta";
  } else if (row.ult_paga_comp !== null) {
    const proximaComp = somarUmMes(row.ult_paga_comp);
    faturaAtualCompetencia = proximaComp > compCal ? proximaComp : compCal;
    faturaAtualCents = 0;
    faturaAtualPendenteCents = 0;
    faturaAtualStatus = "aberta";
  }

  return {
    cartao: Cartao.restaurar(
      Number(row.id),
      {
        usuarioId: Number(row.usuario_id),
        contaPagamentoId: Number(row.conta_pagamento_id),
        nome: row.nome,
        bandeira: row.bandeira,
        ultimosDigitos: row.ultimos_digitos,
        limiteCents,
        diaFechamento,
      },
      row.criado_em,
      row.atualizado_em,
    ),
    contaPagamentoNome: row.conta_pagamento_nome,
    limiteUtilizadoCents,
    limiteDisponivelCents: limiteCents - limiteUtilizadoCents,
    faturaAtualCents,
    faturaAtualPendenteCents,
    faturaAtualCompetencia,
    faturaAtualStatus,
  };
};

export class CartaoRepositorioPostgres implements CartaoRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async inserir(cartao: Cartao): Promise<number> {
    try {
      const res = await this.conexao.query<{ id: number }>(
        `INSERT INTO cartao
           (usuario_id, conta_pagamento_id, nome, bandeira, ultimos_digitos,
            limite_centavos, dia_fechamento, dia_vencimento, criado_em, atualizado_em)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9)
         RETURNING id`,
        [
          cartao.usuarioId,
          cartao.contaPagamentoId,
          cartao.nome,
          cartao.bandeira,
          cartao.ultimosDigitos,
          cartao.limite.centavos,
          cartao.diaFechamento,
          cartao.criadoEm,
          cartao.atualizadoEm,
        ],
      );
      return Number(res.rows[0]!.id);
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscar(ownerId: number, id: number, hoje: string): Promise<CartaoComResumo | null> {
    const res = await this.conexao.query<RowCartao>(
      `${SQL_CARTAO_BASE} WHERE ct.usuario_id = $1 AND ct.id = $2`,
      [ownerId, id],
    );
    const row = res.rows[0];
    return row === undefined ? null : paraCartaoComResumo(row, hoje);
  }

  async atualizar(cartao: Cartao): Promise<void> {
    try {
      await this.conexao.transacao(async (client) => {
        const res = await client.query(
          `UPDATE cartao
              SET conta_pagamento_id = $1, nome = $2, bandeira = $3, ultimos_digitos = $4,
                  limite_centavos = $5, dia_fechamento = $6, atualizado_em = $7
            WHERE usuario_id = $8 AND id = $9`,
          [
            cartao.contaPagamentoId,
            cartao.nome,
            cartao.bandeira,
            cartao.ultimosDigitos,
            cartao.limite.centavos,
            cartao.diaFechamento,
            cartao.atualizadoEm,
            cartao.usuarioId,
            cartao.id,
          ],
        );
        if ((res.rowCount ?? 0) === 0) throw new NaoEncontradoError("Cartão");

        await client.query(
          `UPDATE lancamento
              SET conta_id = $1, atualizado_em = $2
            WHERE usuario_id = $3 AND cartao_id = $4 AND pago_em IS NULL AND conta_id <> $1`,
          [cartao.contaPagamentoId, cartao.atualizadoEm, cartao.usuarioId, cartao.id],
        );
      });
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeInsercao(erro);
    }
  }

  async remover(ownerId: number, id: number): Promise<void> {
    try {
      const res = await this.conexao.query(
        "DELETE FROM cartao WHERE usuario_id = $1 AND id = $2",
        [ownerId, id],
      );
      if ((res.rowCount ?? 0) === 0) throw new NaoEncontradoError("Cartão");
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeExclusao(erro, "Cartão");
    }
  }

  async listar(
    ownerId: number,
    paginacao: Paginacao,
    hoje: string,
  ): Promise<{ itens: CartaoComResumo[]; total: number }> {
    const totalRes = await this.conexao.query<{ total: string | number }>(
      "SELECT COUNT(*) AS total FROM cartao WHERE usuario_id = $1",
      [ownerId],
    );
    const total = Number(totalRes.rows[0]?.total ?? 0);

    const linhasRes = await this.conexao.query<RowCartao>(
      `${SQL_CARTAO_BASE} WHERE ct.usuario_id = $1
        ORDER BY ct.id ASC LIMIT $2 OFFSET $3`,
      [
        ownerId,
        paginacao.pageSize,
        (paginacao.page - 1) * paginacao.pageSize,
      ],
    );

    return { itens: linhasRes.rows.map((r) => paraCartaoComResumo(r, hoje)), total };
  }

  async fatura(ownerId: number, cartaoId: number, competencia: string): Promise<FaturaDoCartao> {
    const res = await this.conexao.query<RowItemFatura>(
      `SELECT l.id, l.tipo, l.descricao, l.valor_centavos, l.data,
              COALESCE(l.fatura_vencimento, l.data) AS data_vencimento, l.pago_em,
              c.id AS conta_id, c.nome AS conta_nome,
              cd.id AS destino_id, cd.nome AS destino_nome,
              cat.id AS categoria_id, cat.nome AS categoria_nome,
              l.parcela_atual, l.parcela_total,
              l.fatura_vencimento, l.cartao_tipo, l.cartao_final
         FROM lancamento l
         JOIN conta c      ON c.id = l.conta_id AND c.usuario_id = l.usuario_id
         LEFT JOIN conta cd ON cd.id = l.conta_destino_id AND cd.usuario_id = l.usuario_id
         JOIN categoria cat ON cat.id = l.categoria_id AND cat.usuario_id = l.usuario_id
        WHERE l.usuario_id = $1 AND l.cartao_id = $2 AND l.fatura_competencia = $3
        ORDER BY l.data ASC, l.id ASC`,
      [ownerId, cartaoId, competencia],
    );

    let totalCents = 0;
    let pagoCents = 0;
    let pendenteCents = 0;
    let dataVencimento: string | null = null;
    const itens: ItemFaturaLista[] = res.rows.map((row) => {
      const valor = Number(row.valor_centavos);
      totalCents += valor;
      if (row.pago_em !== null) pagoCents += valor;
      else pendenteCents += valor;
      if (dataVencimento === null && row.fatura_vencimento) {
        dataVencimento = row.fatura_vencimento;
      }
      return {
        ...paraLinha(row),
        parcelaAtual: row.parcela_atual === null ? null : Number(row.parcela_atual),
        parcelaTotal: row.parcela_total === null ? null : Number(row.parcela_total),
        cartaoTipo: row.cartao_tipo ?? null,
        cartaoFinal: row.cartao_final ?? null,
      };
    });

    const status: FaturaDoCartao["status"] =
      itens.length === 0 ? "vazia" : pendenteCents === 0 ? "paga" : "aberta";

    return {
      cartaoId,
      competencia,
      status,
      dataVencimento,
      totalCents,
      pagoCents,
      pendenteCents,
      itens,
    };
  }

  async pagarFatura(
    ownerId: number,
    cartaoId: number,
    competencia: string,
    pagoEmIso: string,
    contaPagamentoId?: number,
  ): Promise<number> {
    return this.conexao.transacao(async (client) => {
      if (contaPagamentoId !== undefined) {
        const res = await client.query(
          `UPDATE lancamento
              SET pago_em = $1, atualizado_em = $1, conta_id = $2
            WHERE usuario_id = $3 AND cartao_id = $4 AND fatura_competencia = $5 AND pago_em IS NULL`,
          [pagoEmIso, contaPagamentoId, ownerId, cartaoId, competencia],
        );
        return res.rowCount ?? 0;
      }
      const res = await client.query(
        `UPDATE lancamento
            SET pago_em = $1, atualizado_em = $1
          WHERE usuario_id = $2 AND cartao_id = $3 AND fatura_competencia = $4 AND pago_em IS NULL`,
        [pagoEmIso, ownerId, cartaoId, competencia],
      );
      return res.rowCount ?? 0;
    });
  }

  async desfazerPagamentoFatura(
    ownerId: number,
    cartaoId: number,
    competencia: string,
    agoraIso: string,
  ): Promise<number> {
    const res = await this.conexao.query(
      `UPDATE lancamento
          SET pago_em = NULL, atualizado_em = $1
        WHERE usuario_id = $2 AND cartao_id = $3 AND fatura_competencia = $4 AND pago_em IS NOT NULL`,
      [agoraIso, ownerId, cartaoId, competencia],
    );
    return res.rowCount ?? 0;
  }

  async chavesExistentes(ownerId: number, chaves: string[]): Promise<Set<string>> {
    if (chaves.length === 0) return new Set();
    const res = await this.conexao.query<{ chave_dedup: string }>(
      "SELECT chave_dedup FROM lancamento WHERE usuario_id = $1 AND chave_dedup = ANY($2::text[])",
      [ownerId, chaves],
    );
    return new Set(res.rows.map((r) => r.chave_dedup));
  }

  async listarItensExistentes(
    ownerId: number,
    cartaoId: number,
    filtroDatas?: { minData: string; maxData: string },
  ): Promise<ItemExistenteCartao[]> {
    const params: (string | number)[] = [ownerId, cartaoId];
    const filtroSql = filtroDatas ? " AND data >= $3 AND data <= $4" : "";
    if (filtroDatas) {
      params.push(filtroDatas.minData, filtroDatas.maxData);
    }
    const res = await this.conexao.query<{
      id: string | number;
      chave_dedup: string | null;
      data: string;
      descricao: string;
      valor_centavos: string | number;
      parcela_atual: number | null;
      parcela_total: number | null;
      fatura_competencia: string | null;
      fatura_vencimento: string | null;
      cartao_tipo: string | null;
      cartao_final: string | null;
    }>(
      `SELECT id, chave_dedup, data, descricao, valor_centavos,
              parcela_atual, parcela_total, fatura_competencia,
              fatura_vencimento, cartao_tipo, cartao_final
         FROM lancamento
        WHERE usuario_id = $1 AND cartao_id = $2${filtroSql}
        ORDER BY id ASC`,
      params,
    );
    return res.rows.map((r) => ({
      id: Number(r.id),
      chaveDedup: r.chave_dedup,
      data: r.data,
      descricao: r.descricao,
      valorCents: Number(r.valor_centavos),
      parcelaAtual: r.parcela_atual === null ? null : Number(r.parcela_atual),
      parcelaTotal: r.parcela_total === null ? null : Number(r.parcela_total),
      faturaCompetencia: r.fatura_competencia,
      faturaVencimento: r.fatura_vencimento,
      cartaoTipo: r.cartao_tipo,
      cartaoFinal: r.cartao_final,
    }));
  }

  async confirmarImportacao(dados: {
    ownerId: number;
    cartaoId: number;
    contaPagamentoId: number;
    competencia: string;
    dataVencimento: string;
    arquivoHash: string;
    arquivoNome: string;
    fonte: "pdf" | "xlsx" | "csv";
    agoraIso: string;
    itens: ItemImportacaoConfirmada[];
  }): Promise<ResultadoImportacaoFatura> {
    return this.conexao.transacao(async (client) => {
      const imp = await client.query<{ id: number }>(
        `INSERT INTO importacao
           (usuario_id, cartao_id, competencia, fonte, arquivo_hash, arquivo_nome, linhas_total, linhas_novas, criado_em, processado_em)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, $8)
         RETURNING id`,
        [
          dados.ownerId,
          dados.cartaoId,
          dados.competencia,
          dados.fonte,
          dados.arquivoHash,
          dados.arquivoNome,
          dados.itens.length,
          dados.agoraIso,
        ],
      );
      const importacaoId = Number(imp.rows[0]!.id);

      const janela = calcularJanelaDatas(dados.itens);
      const paramsExist: (string | number)[] = [dados.ownerId, dados.cartaoId];
      const filtroSql = janela ? " AND data >= $3 AND data <= $4" : "";
      if (janela) {
        paramsExist.push(janela.minData, janela.maxData);
      }

      const existRes = await client.query<{
        id: string | number;
        chave_dedup: string | null;
        data: string;
        descricao: string;
        valor_centavos: string | number;
        parcela_atual: number | null;
        parcela_total: number | null;
        fatura_competencia: string | null;
        fatura_vencimento: string | null;
        cartao_tipo: string | null;
        cartao_final: string | null;
      }>(
        `SELECT id, chave_dedup, data, descricao, valor_centavos,
                parcela_atual, parcela_total, fatura_competencia,
                fatura_vencimento, cartao_tipo, cartao_final
           FROM lancamento
          WHERE usuario_id = $1 AND cartao_id = $2${filtroSql}
          ORDER BY id ASC`,
        paramsExist,
      );
      const existentes: ItemExistenteCartao[] = existRes.rows.map((r) => ({
        id: Number(r.id),
        chaveDedup: r.chave_dedup,
        data: r.data,
        descricao: r.descricao,
        valorCents: Number(r.valor_centavos),
        parcelaAtual: r.parcela_atual === null ? null : Number(r.parcela_atual),
        parcelaTotal: r.parcela_total === null ? null : Number(r.parcela_total),
        faturaCompetencia: r.fatura_competencia,
        faturaVencimento: r.fatura_vencimento,
        cartaoTipo: r.cartao_tipo,
        cartaoFinal: r.cartao_final,
      }));
      const indice = criarIndiceConciliacao(existentes);
      const usados = new Set<number>();
      const chavesEmUso = new Set(
        existentes.map((e) => e.chaveDedup).filter((c): c is string => Boolean(c)),
      );

      let linhasNovas = 0;
      let linhasAtualizadas = 0;
      for (const item of dados.itens) {
        const existente = conciliarItemExistente(item, indice, usados);
        if (existente) {
          const precisaAtualizar =
            existente.faturaCompetencia !== dados.competencia ||
            existente.faturaVencimento !== dados.dataVencimento ||
            (item.parcelaAtual !== null && existente.parcelaAtual !== item.parcelaAtual) ||
            (item.parcelaTotal !== null && existente.parcelaTotal !== item.parcelaTotal) ||
            (item.cartaoTipo !== null && existente.cartaoTipo !== item.cartaoTipo) ||
            (item.cartaoFinal !== null && existente.cartaoFinal !== item.cartaoFinal);

          if (precisaAtualizar) {
            const podeAtualizarChave =
              existente.chaveDedup !== item.chaveDedup && !chavesEmUso.has(item.chaveDedup);
            if (podeAtualizarChave) {
              chavesEmUso.add(item.chaveDedup);
            }
            const novaChave = podeAtualizarChave ? item.chaveDedup : existente.chaveDedup;
            await client.query(
              `UPDATE lancamento
                  SET fatura_competencia = $1,
                      fatura_vencimento = $2,
                      parcela_atual = COALESCE($3, parcela_atual),
                      parcela_total = COALESCE($4, parcela_total),
                      cartao_tipo = COALESCE($5, cartao_tipo),
                      cartao_final = COALESCE($6, cartao_final),
                      chave_dedup = $7,
                      atualizado_em = $8
                WHERE id = $9 AND usuario_id = $10`,
              [
                dados.competencia,
                dados.dataVencimento,
                item.parcelaAtual,
                item.parcelaTotal,
                item.cartaoTipo,
                item.cartaoFinal,
                novaChave,
                dados.agoraIso,
                existente.id,
                dados.ownerId,
              ],
            );
            linhasAtualizadas += 1;
          }
          continue;
        }

        const res = await client.query(
          `INSERT INTO lancamento
             (usuario_id, conta_id, categoria_id, conta_destino_id, tipo, descricao,
              valor_centavos, data, pago_em, recorrente, fonte, importacao_id,
              chave_dedup, cartao_id, fatura_competencia, fatura_vencimento,
              parcela_atual, parcela_total, cartao_tipo, cartao_final,
              criado_em, atualizado_em)
           VALUES ($1, $2, $3, NULL, 'saida', $4, $5, $6, NULL, 0, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $17)
           ON CONFLICT (usuario_id, chave_dedup) WHERE chave_dedup IS NOT NULL DO NOTHING`,
          [
            dados.ownerId,
            dados.contaPagamentoId,
            item.categoriaId,
            item.descricao,
            item.valorCents,
            item.data,
            dados.fonte,
            importacaoId,
            item.chaveDedup,
            dados.cartaoId,
            dados.competencia,
            dados.dataVencimento,
            item.parcelaAtual,
            item.parcelaTotal,
            item.cartaoTipo,
            item.cartaoFinal,
            dados.agoraIso,
          ],
        );
        linhasNovas += res.rowCount ?? 0;
      }

      await client.query("UPDATE importacao SET linhas_novas = $1 WHERE id = $2", [
        linhasNovas,
        importacaoId,
      ]);

      return {
        importacaoId,
        linhasTotal: dados.itens.length,
        linhasNovas,
        linhasAtualizadas,
        linhasIgnoradas: dados.itens.length - linhasNovas - linhasAtualizadas,
      };
    });
  }
}
