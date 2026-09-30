/**
 * Repositórios — implementação das portas com better-sqlite3 encapsulado
 * (SPEC-TECH I §3.2). Consultas seguem as canônicas da III §3.2; ban list III §8
 * respeitada (sem `strftime`/`lower`/`rowid` — comparação textual de ISO).
 * Colunas são assunto daqui (§5.6): o agregado nunca vira com nome de coluna.
 */
import {
  Categoria,
  Competencia,
  Conta,
  Dinheiro,
  Lancamento,
  NaoEncontradoError,
} from "../../application";
import type {
  CategoriaRepositorio,
  ContaComSaldos,
  ContaRepositorio,
  FiltroLancamentos,
  LancamentoRepositorio,
  LinhaLancamentoLista,
  Paginacao,
  ResumoDoMes,
  SaudacaoRepositorio,
  TipoConta,
  TipoLancamento,
} from "../../application";
import type { Conexao } from "./conexao";
import { erroDeExclusao, erroDeInsercao } from "./erros-sqlite";

/* ---------- rows (colunas são assunto do adaptador, §5.6) ---------- */

interface RowLancamentoLista {
  id: number;
  tipo: TipoLancamento;
  descricao: string;
  valor_centavos: number;
  data: string;
  pago_em: string | null;
  conta_id: number;
  conta_nome: string;
  destino_id: number | null;
  destino_nome: string | null;
  categoria_id: number;
  categoria_nome: string;
}

interface RowLancamento {
  id: number;
  usuario_id: number;
  conta_id: number;
  categoria_id: number;
  conta_destino_id: number | null;
  tipo: TipoLancamento;
  descricao: string;
  valor_centavos: number;
  data: string;
  pago_em: string | null;
  fonte: string;
  chave_dedup: string | null;
  criado_em: string;
  atualizado_em: string;
}

interface RowConta {
  id: number;
  usuario_id: number;
  nome: string;
  tipo: TipoConta;
  saldo_inicial_centavos: number;
  criado_em: string;
  atualizado_em: string;
  disponivel_centavos?: number;
  projetado_centavos?: number;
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
  id: row.id,
  tipo: row.tipo,
  descricao: row.descricao,
  valorCents: row.valor_centavos,
  data: row.data,
  status: row.pago_em === null ? "pendente" : "pago",
  pagoEm: row.pago_em,
  conta: { id: row.conta_id, nome: row.conta_nome },
  contaDestino:
    row.destino_id === null || row.destino_nome === null
      ? null
      : { id: row.destino_id, nome: row.destino_nome },
  categoria: { id: row.categoria_id, nome: row.categoria_nome },
});

const paraEntidade = (row: RowLancamento): Lancamento =>
  Lancamento.restaurar(
    row.id,
    {
      usuarioId: row.usuario_id,
      contaId: row.conta_id,
      categoriaId: row.categoria_id,
      contaDestinoId: row.conta_destino_id,
      tipo: row.tipo,
      descricao: row.descricao,
      valorCents: row.valor_centavos,
      data: row.data,
    },
    {
      pagoEm: row.pago_em,
      fonte: row.fonte,
      chaveDedup: row.chave_dedup,
      criadoEm: row.criado_em,
      atualizadoEm: row.atualizado_em,
    },
  );

const paraContaComSaldos = (row: RowConta): ContaComSaldos => ({
  conta: Conta.restaurar(
    row.id,
    row.usuario_id,
    row.nome,
    row.tipo,
    Dinheiro.de(row.saldo_inicial_centavos),
    row.criado_em,
    row.atualizado_em,
  ),
  saldoDisponivelCents: row.disponivel_centavos ?? row.saldo_inicial_centavos,
  saldoProjetadoCents: row.projetado_centavos ?? row.saldo_inicial_centavos,
});

/* ---------- lançamentos ---------- */

const SQL_LANCAMENTO_LISTA = `
SELECT l.id, l.tipo, l.descricao, l.valor_centavos, l.data, l.pago_em,
       c.id AS conta_id, c.nome AS conta_nome,
       cd.id AS destino_id, cd.nome AS destino_nome,
       cat.id AS categoria_id, cat.nome AS categoria_nome
  FROM lancamento l
  JOIN conta c     ON c.id  = l.conta_id
  LEFT JOIN conta cd ON cd.id = l.conta_destino_id
  JOIN categoria cat ON cat.id = l.categoria_id`;

export class LancamentoRepositorioSqlite implements LancamentoRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async inserir(lancamento: Lancamento): Promise<number> {
    try {
      const info = this.conexao.db
        .prepare(
          `INSERT INTO lancamento
             (usuario_id, conta_id, categoria_id, conta_destino_id, tipo, descricao,
              valor_centavos, data, pago_em, recorrente, fonte, importacao_id,
              chave_dedup, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?, ?, ?)`,
        )
        .run(
          lancamento.usuarioId,
          lancamento.contaId,
          lancamento.categoriaId,
          lancamento.contaDestinoId,
          lancamento.tipo,
          lancamento.descricao,
          lancamento.valor.centavos,
          lancamento.data.toString(),
          lancamento.pagoEm,
          lancamento.fonte,
          lancamento.chaveDedup,
          lancamento.criadoEm,
          lancamento.atualizadoEm,
        );
      return Number(info.lastInsertRowid);
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscar(ownerId: number, id: number): Promise<Lancamento | null> {
    const row = this.conexao.db
      .prepare(
        `SELECT id, usuario_id, conta_id, categoria_id, conta_destino_id, tipo, descricao,
                valor_centavos, data, pago_em, fonte, chave_dedup, criado_em, atualizado_em
           FROM lancamento WHERE usuario_id = ? AND id = ?`,
      )
      .get(ownerId, id) as RowLancamento | undefined;
    return row === undefined ? null : paraEntidade(row);
  }

  async buscarParaLista(ownerId: number, id: number): Promise<LinhaLancamentoLista | null> {
    const row = this.conexao.db
      .prepare(`${SQL_LANCAMENTO_LISTA} WHERE l.usuario_id = ? AND l.id = ?`)
      .get(ownerId, id) as RowLancamentoLista | undefined;
    return row === undefined ? null : paraLinha(row);
  }

  async atualizar(lancamento: Lancamento): Promise<void> {
    const info = this.conexao.db
      .prepare(
        `UPDATE lancamento
            SET conta_id = ?, categoria_id = ?, conta_destino_id = ?, tipo = ?,
                descricao = ?, valor_centavos = ?, data = ?, pago_em = ?, atualizado_em = ?
          WHERE usuario_id = ? AND id = ?`,
      )
      .run(
        lancamento.contaId,
        lancamento.categoriaId,
        lancamento.contaDestinoId,
        lancamento.tipo,
        lancamento.descricao,
        lancamento.valor.centavos,
        lancamento.data.toString(),
        lancamento.pagoEm,
        lancamento.atualizadoEm,
        lancamento.usuarioId,
        lancamento.id,
      );
    if (info.changes === 0) throw new NaoEncontradoError("Lançamento");
  }

  async remover(ownerId: number, id: number): Promise<void> {
    const info = this.conexao.db
      .prepare("DELETE FROM lancamento WHERE usuario_id = ? AND id = ?")
      .run(ownerId, id);
    if (info.changes === 0) throw new NaoEncontradoError("Lançamento");
  }

  async listar(
    filtro: FiltroLancamentos,
  ): Promise<{ itens: LinhaLancamentoLista[]; total: number }> {
    const where: string[] = ["l.usuario_id = ?"];
    const params: (string | number)[] = [filtro.ownerId];

    if (filtro.status === "pago") where.push("l.pago_em IS NOT NULL");
    if (filtro.status === "pendente") where.push("l.pago_em IS NULL");
    if (filtro.competencia !== undefined) {
      const competencia = Competencia.de(filtro.competencia);
      where.push("l.data >= ?", "l.data <= ?");
      params.push(competencia.inicio().toString(), competencia.fim().toString());
    }

    const direcao = filtro.ordem === "data_asc" ? "ASC" : "DESC";
    const clausula = `WHERE ${where.join(" AND ")}`;

    const total = (
      this.conexao.db
        .prepare(`SELECT COUNT(*) AS total FROM lancamento l ${clausula}`)
        .get(...params) as { total: number }
    ).total;

    const linhas = this.conexao.db
      .prepare(
        `${SQL_LANCAMENTO_LISTA} ${clausula}
          ORDER BY l.data ${direcao}, l.id ${direcao}
          LIMIT ? OFFSET ?`,
      )
      .all(...params, filtro.pageSize, (filtro.page - 1) * filtro.pageSize) as RowLancamentoLista[];

    return { itens: linhas.map(paraLinha), total };
  }

  async resumo(ownerId: number, competencia: string, hoje: string): Promise<ResumoDoMes> {
    const db = this.conexao.db;
    const comp = Competencia.de(competencia);
    const inicio = comp.inicio().toString();
    const fim = comp.fim().toString();

    // Saldo sempre-agora (R1): inicial global + Σ pagas (transferência anula no agregado).
    const inicial = (
      db
        .prepare("SELECT COALESCE(SUM(saldo_inicial_centavos), 0) AS v FROM conta WHERE usuario_id = ?")
        .get(ownerId) as { v: number }
    ).v;
    const somaDelta = (somentePagas: boolean): number =>
      (
        db
          .prepare(
            `SELECT COALESCE(SUM(CASE
                 WHEN tipo = 'entrada' THEN valor_centavos
                 WHEN tipo = 'saida'  THEN -valor_centavos
                 ELSE 0 END), 0) AS v
               FROM lancamento
              WHERE usuario_id = ?${somentePagas ? " AND pago_em IS NOT NULL" : ""}`,
          )
          .get(ownerId) as { v: number }
      ).v;

    // Comprometido da competência (R4: pago + pendente).
    const comprometido = db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor_centavos ELSE 0 END), 0) AS entradas,
                COALESCE(SUM(CASE WHEN tipo = 'saida'  THEN valor_centavos ELSE 0 END), 0) AS saidas
           FROM lancamento
          WHERE usuario_id = ? AND data >= ? AND data <= ?`,
      )
      .get(ownerId, inicio, fim) as { entradas: number; saidas: number };

    // porStatus (III §3.2-c): competência + tipo='saida' — base dos cards.
    const porStatus = db
      .prepare(
        `SELECT COALESCE(SUM(valor_centavos) FILTER (WHERE pago_em IS NOT NULL), 0)     AS pago,
                COALESCE(SUM(valor_centavos) FILTER (WHERE pago_em IS NULL), 0)         AS pendente,
                COALESCE(SUM(valor_centavos) FILTER (WHERE pago_em IS NULL AND data < ?), 0) AS atrasado,
                COUNT(*) FILTER (WHERE pago_em IS NOT NULL)                             AS qtd_pago,
                COUNT(*) FILTER (WHERE pago_em IS NULL)                                 AS qtd_pendente,
                COUNT(*) FILTER (WHERE pago_em IS NULL AND data < ?)                    AS qtd_atrasado
           FROM lancamento
          WHERE usuario_id = ? AND tipo = 'saida' AND data >= ? AND data <= ?`,
      )
      .get(hoje, hoje, ownerId, inicio, fim) as {
      pago: number;
      pendente: number;
      atrasado: number;
      qtd_pago: number;
      qtd_pendente: number;
      qtd_atrasado: number;
    };

    // atrasadosGlobais (SPEC-PROD §2.1, INC-14): global, sem filtro de tipo/competência.
    const globais = db
      .prepare(
        `SELECT MIN(data) AS desde, COALESCE(SUM(valor_centavos), 0) AS total
           FROM lancamento
          WHERE usuario_id = ? AND pago_em IS NULL AND data < ?`,
      )
      .get(ownerId, hoje) as { desde: string | null; total: number };

    // Contrato publicado (contracts/src/relatorios.ts:44) exige `YYYY-MM` — o
    // shape da spec (SPEC-TECH:656 "desde": "2026-07") e o alerta R1a da UI são
    // por mês; a query canônica §3.2-c devolve MIN(data) com data cheia, então
    // trunca no mês aqui. Sem atrasados (MIN = NULL) segue `desde: null`.
    const desdeMes = globais.desde?.slice(0, 7) ?? null;

    return {
      saldo: {
        disponivelCents: inicial + somaDelta(true),
        projetadoCents: inicial + somaDelta(false),
      },
      entradasCents: comprometido.entradas,
      saidasCents: comprometido.saidas,
      margemCents: comprometido.entradas - comprometido.saidas,
      porStatus: {
        pagoCents: porStatus.pago,
        pendenteCents: porStatus.pendente,
        atrasadoCents: porStatus.atrasado,
        qtdPago: porStatus.qtd_pago,
        qtdPendente: porStatus.qtd_pendente,
        qtdAtrasado: porStatus.qtd_atrasado,
      },
      atrasadosGlobais: { totalCents: globais.total, desde: desdeMes },
    };
  }
}

/* ---------- contas (III §3.2-a: saldo disponível/projetado por conta) ---------- */

const SQL_CONTA_SALDOS = `
SELECT c.id, c.usuario_id, c.nome, c.tipo, c.saldo_inicial_centavos, c.criado_em, c.atualizado_em,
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
         CASE l.tipo
           WHEN 'entrada' THEN l.valor_centavos
           WHEN 'saida'  THEN -l.valor_centavos
           WHEN 'transferencia' THEN
             CASE WHEN l.conta_destino_id = c.id THEN l.valor_centavos ELSE -l.valor_centavos END
         END), 0) AS projetado_centavos
  FROM conta c
  LEFT JOIN lancamento l
    ON (l.conta_id = c.id OR l.conta_destino_id = c.id)
   AND l.usuario_id = c.usuario_id`;

export class ContaRepositorioSqlite implements ContaRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async inserir(conta: Conta): Promise<number> {
    try {
      const info = this.conexao.db
        .prepare(
          `INSERT INTO conta (usuario_id, nome, tipo, saldo_inicial_centavos, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          conta.usuarioId,
          conta.nome,
          conta.tipo,
          conta.saldoInicial.centavos,
          conta.criadoEm,
          conta.atualizadoEm,
        );
      return Number(info.lastInsertRowid);
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscar(ownerId: number, id: number): Promise<ContaComSaldos | null> {
    const row = this.conexao.db
      .prepare(`${SQL_CONTA_SALDOS} WHERE c.usuario_id = ? AND c.id = ? GROUP BY c.id`)
      .get(ownerId, id) as RowConta | undefined;
    return row === undefined ? null : paraContaComSaldos(row);
  }

  async atualizar(conta: Conta): Promise<void> {
    const info = this.conexao.db
      .prepare(
        `UPDATE conta SET nome = ?, tipo = ?, saldo_inicial_centavos = ?, atualizado_em = ?
          WHERE usuario_id = ? AND id = ?`,
      )
      .run(
        conta.nome,
        conta.tipo,
        conta.saldoInicial.centavos,
        conta.atualizadoEm,
        conta.usuarioId,
        conta.id,
      );
    if (info.changes === 0) throw new NaoEncontradoError("Conta");
  }

  async remover(ownerId: number, id: number): Promise<void> {
    try {
      const info = this.conexao.db
        .prepare("DELETE FROM conta WHERE usuario_id = ? AND id = ?")
        .run(ownerId, id);
      if (info.changes === 0) throw new NaoEncontradoError("Conta");
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeExclusao(erro, "Conta");
    }
  }

  async listar(
    ownerId: number,
    paginacao: Paginacao,
  ): Promise<{ itens: ContaComSaldos[]; total: number }> {
    const total = (
      this.conexao.db
        .prepare("SELECT COUNT(*) AS total FROM conta WHERE usuario_id = ?")
        .get(ownerId) as { total: number }
    ).total;

    const linhas = this.conexao.db
      .prepare(
        `${SQL_CONTA_SALDOS} WHERE c.usuario_id = ? GROUP BY c.id
          ORDER BY c.id ASC LIMIT ? OFFSET ?`,
      )
      .all(ownerId, paginacao.pageSize, (paginacao.page - 1) * paginacao.pageSize) as RowConta[];

    return { itens: linhas.map(paraContaComSaldos), total };
  }
}

/* ---------- categorias ---------- */

export class CategoriaRepositorioSqlite implements CategoriaRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async inserir(categoria: Categoria): Promise<number> {
    try {
      const info = this.conexao.db
        .prepare(
          `INSERT INTO categoria (usuario_id, nome, padrao, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(
          categoria.usuarioId,
          categoria.nome,
          categoria.padrao ? 1 : 0,
          categoria.criadoEm,
          categoria.atualizadoEm,
        );
      return Number(info.lastInsertRowid);
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscar(ownerId: number, id: number): Promise<Categoria | null> {
    const row = this.conexao.db
      .prepare("SELECT * FROM categoria WHERE usuario_id = ? AND id = ?")
      .get(ownerId, id) as RowCategoria | undefined;
    if (row === undefined) return null;
    return Categoria.restaurar(
      row.id,
      row.usuario_id,
      row.nome,
      row.padrao === 1,
      row.criado_em,
      row.atualizado_em,
    );
  }

  async atualizar(categoria: Categoria): Promise<void> {
    const info = this.conexao.db
      .prepare(
        "UPDATE categoria SET nome = ?, atualizado_em = ? WHERE usuario_id = ? AND id = ?",
      )
      .run(categoria.nome, categoria.atualizadoEm, categoria.usuarioId, categoria.id);
    if (info.changes === 0) throw new NaoEncontradoError("Categoria");
  }

  async remover(ownerId: number, id: number): Promise<void> {
    try {
      const info = this.conexao.db
        .prepare("DELETE FROM categoria WHERE usuario_id = ? AND id = ?")
        .run(ownerId, id);
      if (info.changes === 0) throw new NaoEncontradoError("Categoria");
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeExclusao(erro, "Categoria");
    }
  }

  async listar(
    ownerId: number,
    paginacao: Paginacao,
  ): Promise<{ itens: Categoria[]; total: number }> {
    const total = (
      this.conexao.db
        .prepare("SELECT COUNT(*) AS total FROM categoria WHERE usuario_id = ?")
        .get(ownerId) as { total: number }
    ).total;

    const linhas = this.conexao.db
      .prepare(
        `SELECT * FROM categoria WHERE usuario_id = ?
          ORDER BY id ASC LIMIT ? OFFSET ?`,
      )
      .all(ownerId, paginacao.pageSize, (paginacao.page - 1) * paginacao.pageSize) as RowCategoria[];

    return {
      itens: linhas.map((row) =>
        Categoria.restaurar(
          row.id,
          row.usuario_id,
          row.nome,
          row.padrao === 1,
          row.criado_em,
          row.atualizado_em,
        ),
      ),
      total,
    };
  }
}

/* ---------- healthz (ADR-09 — fora de caso de uso, pela porta do repositório) ---------- */

export class SaudacaoSqlite implements SaudacaoRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async pronto(): Promise<{ db: "up" | "down" }> {
    try {
      const SELECT = this.conexao.db.prepare("SELECT 1 AS ok").get() as { ok: number };
      const foreignKeys = this.conexao.db.pragma("foreign_keys", { simple: true });
      return SELECT.ok === 1 && foreignKeys === 1 ? { db: "up" } : { db: "down" };
    } catch {
      return { db: "down" };
    }
  }
}
