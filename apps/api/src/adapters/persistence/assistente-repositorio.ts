/**
 * Implementações PostgreSQL das portas do Radar Financeiro, Assistente de IA
 * e ExecutorTransacional (via AsyncLocalStorage em Conexao).
 */
import { calcularDataFechamento } from "../../application/index.js";
import type {
  AcaoPropostaHitl,
  AssistenteRepositorio,
  ConversaIa,
  ExecutorTransacional,
  MensagemIa,
  PapelMensagemIa,
  PropostaHitl,
  RadarFaturaFechada,
  RadarFinanceiro,
  RadarImportacaoFaltante,
  RadarItemLancamento,
  RadarRepositorio,
  RegistroAuditoriaIa,
  StatusPropostaHitl,
  TipoLancamento,
} from "../../application/index.js";
import type { Conexao } from "./conexao.js";
import {
  competenciaUltimaFechada,
  EXPR_DATA_EFETIVA,
  somarUmMes,
} from "./repositorios.js";

function somarDiasIso(dataIso: string, dias: number): string {
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  const data = new Date(Date.UTC(ano!, mes! - 1, dia! + dias));
  return data.toISOString().slice(0, 10);
}

function mapearConversa(row: {
  id: string | number;
  usuario_id: string | number;
  titulo: string | null;
  criado_em: string;
  atualizado_em: string;
}): ConversaIa {
  return {
    id: Number(row.id),
    usuarioId: Number(row.usuario_id),
    titulo: row.titulo,
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  };
}

function mapearMensagem(row: {
  id: string | number;
  conversa_id: string | number;
  usuario_id: string | number;
  papel: string;
  conteudo: string;
  modelo: string | null;
  tokens_entrada: string | number | null;
  tokens_saida: string | number | null;
  custo_estimado_centavos: string | number;
  latencia_ms: string | number | null;
  criado_em: string;
}): MensagemIa {
  return {
    id: Number(row.id),
    conversaId: Number(row.conversa_id),
    usuarioId: Number(row.usuario_id),
    papel: row.papel as PapelMensagemIa,
    conteudo: row.conteudo,
    modelo: row.modelo,
    tokensEntrada: row.tokens_entrada === null ? null : Number(row.tokens_entrada),
    tokensSaida: row.tokens_saida === null ? null : Number(row.tokens_saida),
    custoEstimadoCentavos: Number(row.custo_estimado_centavos),
    latenciaMs: row.latencia_ms === null ? null : Number(row.latencia_ms),
    criadoEm: row.criado_em,
  };
}

function mapearProposta(row: {
  id: string | number;
  conversa_id: string | number | null;
  usuario_id: string | number;
  acao: string;
  payload_snapshot: Record<string, unknown>;
  payload_hash: string;
  resumo_legivel: string;
  destaque_atencao: boolean;
  status: string;
  chave_idempotencia: string;
  expira_em: string;
  executada_em: string | null;
  criado_em: string;
}): PropostaHitl {
  return {
    id: Number(row.id),
    conversaId: row.conversa_id === null ? null : Number(row.conversa_id),
    usuarioId: Number(row.usuario_id),
    acao: row.acao as AcaoPropostaHitl,
    payloadSnapshot: row.payload_snapshot,
    payloadHash: row.payload_hash,
    resumoLegivel: row.resumo_legivel,
    destaqueAtencao: Boolean(row.destaque_atencao),
    status: row.status as StatusPropostaHitl,
    chaveIdempotencia: row.chave_idempotencia,
    expiraEm: row.expira_em,
    executadaEm: row.executada_em,
    criadoEm: row.criado_em,
  };
}

export class ExecutorTransacionalPostgres implements ExecutorTransacional {
  constructor(private readonly conexao: Conexao) {}

  async executar<T>(fn: () => Promise<T>): Promise<T> {
    return this.conexao.transacao(() => fn());
  }
}

export class RadarRepositorioPostgres implements RadarRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async consultar(ownerId: number, hoje: string): Promise<RadarFinanceiro> {
    const competenciaAtual = hoje.slice(0, 7);
    const limite7Dias = somarDiasIso(hoje, 7);

    const cteEfetivos = `
      WITH efetivos AS (
        SELECT l.id,
               l.tipo,
               l.descricao,
               l.valor_centavos,
               l.pago_em,
               l.cartao_id,
               l.conta_id,
               c.nome AS conta_nome,
               l.categoria_id,
               cat.nome AS categoria_nome,
               ${EXPR_DATA_EFETIVA} AS data_efetiva
          FROM lancamento l
          JOIN conta c ON c.id = l.conta_id AND c.usuario_id = l.usuario_id
          JOIN categoria cat ON cat.id = l.categoria_id AND cat.usuario_id = l.usuario_id
         WHERE l.usuario_id = $1
      )`;

    type RowLanc = {
      id: string | number;
      tipo: string;
      descricao: string;
      valor_centavos: string | number;
      data_efetiva: string;
      conta_id: string | number;
      conta_nome: string;
      categoria_id: string | number;
      categoria_nome: string;
    };

    const [
      atrasadosRes,
      vencendoRes,
      faturasRes,
      cartoesRes,
      importacoesCartaoRes,
      vencimentosCartaoRes,
      contasSemImpRes,
    ] = await Promise.all([
        this.conexao.query<RowLanc>(
          `${cteEfetivos}
           SELECT id, tipo, descricao, valor_centavos, data_efetiva,
                  conta_id, conta_nome, categoria_id, categoria_nome
             FROM efetivos
            WHERE pago_em IS NULL
              AND cartao_id IS NULL
              AND data_efetiva < $2
            ORDER BY data_efetiva ASC, id ASC`,
          [ownerId, hoje],
        ),
        this.conexao.query<RowLanc>(
          `${cteEfetivos}
           SELECT id, tipo, descricao, valor_centavos, data_efetiva,
                  conta_id, conta_nome, categoria_id, categoria_nome
             FROM efetivos
            WHERE pago_em IS NULL
              AND cartao_id IS NULL
              AND data_efetiva >= $2
              AND data_efetiva <= $3
            ORDER BY data_efetiva ASC, id ASC`,
          [ownerId, hoje, limite7Dias],
        ),
        this.conexao.query<{
          cartao_id: string | number;
          cartao_nome: string;
          dia_fechamento: string | number;
          competencia: string;
          data_vencimento: string | null;
          pendente_cents: string | number;
          qtd_itens_pendentes: string | number;
        }>(
          `SELECT c.id AS cartao_id,
                  c.nome AS cartao_nome,
                  c.dia_fechamento,
                  l.fatura_competencia AS competencia,
                  MAX(l.fatura_vencimento) AS data_vencimento,
                  COALESCE(SUM(l.valor_centavos), 0) AS pendente_cents,
                  COUNT(*) AS qtd_itens_pendentes
             FROM lancamento l
             JOIN cartao c ON c.id = l.cartao_id AND c.usuario_id = l.usuario_id
            WHERE l.usuario_id = $1
              AND l.cartao_id IS NOT NULL
              AND l.fatura_competencia IS NOT NULL
              AND l.pago_em IS NULL
            GROUP BY c.id, c.nome, c.dia_fechamento, l.fatura_competencia
            ORDER BY l.fatura_competencia ASC, c.nome ASC`,
          [ownerId],
        ),
        this.conexao.query<{
          id: string | number;
          nome: string;
          dia_fechamento: string | number;
          pend_comp: string | null;
          ult_paga_comp: string | null;
        }>(
          `SELECT ct.id,
                  ct.nome,
                  ct.dia_fechamento,
                  pend.fatura_competencia AS pend_comp,
                  ult_paga.fatura_competencia AS ult_paga_comp
             FROM cartao ct
             LEFT JOIN LATERAL (
               SELECT l.fatura_competencia
                 FROM lancamento l
                WHERE l.cartao_id = ct.id AND l.usuario_id = ct.usuario_id
                  AND l.fatura_competencia IS NOT NULL
                GROUP BY l.fatura_competencia
                HAVING COUNT(*) FILTER (WHERE l.pago_em IS NULL) > 0
                ORDER BY l.fatura_competencia ASC
                LIMIT 1
             ) pend ON true
             LEFT JOIN LATERAL (
               SELECT l.fatura_competencia
                 FROM lancamento l
                WHERE l.cartao_id = ct.id AND l.usuario_id = ct.usuario_id
                  AND l.fatura_competencia IS NOT NULL
                GROUP BY l.fatura_competencia
                HAVING BOOL_AND(l.pago_em IS NOT NULL)
                ORDER BY l.fatura_competencia DESC NULLS LAST
                LIMIT 1
             ) ult_paga ON true
            WHERE ct.usuario_id = $1
            ORDER BY ct.nome ASC`,
          [ownerId],
        ),
        this.conexao.query<{
          cartao_id: string | number;
          competencia: string;
        }>(
          `SELECT DISTINCT cartao_id, competencia
             FROM importacao
            WHERE usuario_id = $1
              AND cartao_id IS NOT NULL
              AND competencia IS NOT NULL`,
          [ownerId],
        ),
        this.conexao.query<{
          cartao_id: string | number;
          fatura_competencia: string;
          data_vencimento: string | null;
        }>(
          `SELECT cartao_id,
                  fatura_competencia,
                  MAX(fatura_vencimento) AS data_vencimento
             FROM lancamento
            WHERE usuario_id = $1
              AND cartao_id IS NOT NULL
              AND fatura_competencia IS NOT NULL
            GROUP BY cartao_id, fatura_competencia`,
          [ownerId],
        ),
        this.conexao.query<{
          id: string | number;
          nome: string;
        }>(
          `SELECT c.id, c.nome
             FROM conta c
            WHERE c.usuario_id = $1
              AND (
                c.importacao_mensal = TRUE
                OR EXISTS (
                  SELECT 1
                    FROM importacao i_prev
                   WHERE i_prev.usuario_id = $1
                     AND i_prev.conta_id = c.id
                )
              )
              AND NOT EXISTS (
                SELECT 1
                  FROM importacao i_cur
                 WHERE i_cur.usuario_id = $1
                   AND i_cur.conta_id = c.id
                   AND i_cur.competencia = $2
              )
            ORDER BY c.nome ASC`,
          [ownerId, competenciaAtual],
        ),
      ]);

    const mapLanc = (r: RowLanc): RadarItemLancamento => ({
      id: Number(r.id),
      tipo: r.tipo as TipoLancamento,
      descricao: r.descricao,
      valorCents: Number(r.valor_centavos),
      dataEfetiva: r.data_efetiva,
      contaId: Number(r.conta_id),
      contaNome: r.conta_nome,
      categoriaId: Number(r.categoria_id),
      categoriaNome: r.categoria_nome,
    });

    const faturasFechadasNaoPagas: RadarFaturaFechada[] = [];
    for (const f of faturasRes.rows) {
      const dataFechamento = calcularDataFechamento(
        f.competencia,
        Number(f.dia_fechamento),
        f.data_vencimento,
      );
      if (dataFechamento <= hoje) {
        faturasFechadasNaoPagas.push({
          cartaoId: Number(f.cartao_id),
          cartaoNome: f.cartao_nome,
          competencia: f.competencia,
          dataFechamento,
          dataVencimento: f.data_vencimento,
          pendenteCents: Number(f.pendente_cents),
          qtdItensPendentes: Number(f.qtd_itens_pendentes),
        });
      }
    }

    const importacoesCartao = new Set(
      importacoesCartaoRes.rows.map(
        (r) => `${Number(r.cartao_id)}|${r.competencia}`,
      ),
    );
    const vencimentoPorCartaoComp = new Map(
      vencimentosCartaoRes.rows.map((r) => [
        `${Number(r.cartao_id)}|${r.fatura_competencia}`,
        r.data_vencimento,
      ]),
    );

    const importacoesFaltantes: RadarImportacaoFaltante[] = [];
    for (const c of cartoesRes.rows) {
      const cartaoId = Number(c.id);
      const diaFechamento = Number(c.dia_fechamento);
      // Fatura pendente mais antiga quando existe; sem pendência, a importação
      // esperada é a última competência já fechada, avançando para o mês
      // seguinte à última fatura paga somente quando isso for posterior.
      let competenciaEsperada = competenciaUltimaFechada(hoje, diaFechamento);
      if (c.pend_comp !== null) {
        competenciaEsperada = c.pend_comp;
      } else if (c.ult_paga_comp !== null) {
        const proxima = somarUmMes(c.ult_paga_comp);
        if (proxima > competenciaEsperada) {
          competenciaEsperada = proxima;
        }
      }

      const chave = `${cartaoId}|${competenciaEsperada}`;
      if (importacoesCartao.has(chave)) continue;

      const dataVencimento = vencimentoPorCartaoComp.get(chave) ?? null;
      const dataFechamento = calcularDataFechamento(
        competenciaEsperada,
        diaFechamento,
        dataVencimento,
      );
      if (dataFechamento <= hoje) {
        importacoesFaltantes.push({
          origemTipo: "cartao",
          origemId: cartaoId,
          origemNome: c.nome,
          competencia: competenciaEsperada,
        });
      }
    }
    for (const conta of contasSemImpRes.rows) {
      importacoesFaltantes.push({
        origemTipo: "conta",
        origemId: Number(conta.id),
        origemNome: conta.nome,
        competencia: competenciaAtual,
      });
    }

    return {
      referenciaData: hoje,
      referenciaCompetencia: competenciaAtual,
      atrasados: atrasadosRes.rows.map(mapLanc),
      vencendoEm7Dias: vencendoRes.rows.map(mapLanc),
      faturasFechadasNaoPagas,
      importacoesFaltantes,
    };
  }
}

export class AssistenteRepositorioPostgres implements AssistenteRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async criarConversa(
    ownerId: number,
    titulo: string | null,
    agoraIso: string,
  ): Promise<ConversaIa> {
    const res = await this.conexao.query<{
      id: string | number;
      usuario_id: string | number;
      titulo: string | null;
      criado_em: string;
      atualizado_em: string;
    }>(
      `INSERT INTO ia_conversa (usuario_id, titulo, criado_em, atualizado_em)
       VALUES ($1, $2, $3, $3)
       RETURNING id, usuario_id, titulo, criado_em, atualizado_em`,
      [ownerId, titulo, agoraIso],
    );
    return mapearConversa(res.rows[0]!);
  }

  async listarConversas(ownerId: number): Promise<ConversaIa[]> {
    const res = await this.conexao.query<{
      id: string | number;
      usuario_id: string | number;
      titulo: string | null;
      criado_em: string;
      atualizado_em: string;
    }>(
      `SELECT id, usuario_id, titulo, criado_em, atualizado_em
         FROM ia_conversa
        WHERE usuario_id = $1
        ORDER BY atualizado_em DESC, id DESC`,
      [ownerId],
    );
    return res.rows.map(mapearConversa);
  }

  async buscarConversa(
    ownerId: number,
    conversaId: number,
  ): Promise<ConversaIa | null> {
    const res = await this.conexao.query<{
      id: string | number;
      usuario_id: string | number;
      titulo: string | null;
      criado_em: string;
      atualizado_em: string;
    }>(
      `SELECT id, usuario_id, titulo, criado_em, atualizado_em
         FROM ia_conversa
        WHERE id = $1 AND usuario_id = $2`,
      [conversaId, ownerId],
    );
    return res.rows[0] ? mapearConversa(res.rows[0]) : null;
  }

  async atualizarConversa(
    ownerId: number,
    conversaId: number,
    dados: { titulo?: string | null; atualizadoEm: string },
  ): Promise<void> {
    if (dados.titulo !== undefined) {
      await this.conexao.query(
        `UPDATE ia_conversa
            SET titulo = $3,
                atualizado_em = $4
          WHERE id = $1 AND usuario_id = $2`,
        [conversaId, ownerId, dados.titulo, dados.atualizadoEm],
      );
      return;
    }
    await this.conexao.query(
      `UPDATE ia_conversa
          SET atualizado_em = $3
        WHERE id = $1 AND usuario_id = $2`,
      [conversaId, ownerId, dados.atualizadoEm],
    );
  }

  async removerConversa(ownerId: number, conversaId: number): Promise<boolean> {
    const res = await this.conexao.query(
      `DELETE FROM ia_conversa
        WHERE id = $1 AND usuario_id = $2`,
      [conversaId, ownerId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async inserirMensagem(dados: Omit<MensagemIa, "id">): Promise<MensagemIa> {
    const res = await this.conexao.query<{
      id: string | number;
      conversa_id: string | number;
      usuario_id: string | number;
      papel: string;
      conteudo: string;
      modelo: string | null;
      tokens_entrada: string | number | null;
      tokens_saida: string | number | null;
      custo_estimado_centavos: string | number;
      latencia_ms: string | number | null;
      criado_em: string;
    }>(
      `INSERT INTO ia_mensagem
         (conversa_id, usuario_id, papel, conteudo, modelo, tokens_entrada,
          tokens_saida, custo_estimado_centavos, latencia_ms, criado_em)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, conversa_id, usuario_id, papel, conteudo, modelo,
                 tokens_entrada, tokens_saida, custo_estimado_centavos,
                 latencia_ms, criado_em`,
      [
        dados.conversaId,
        dados.usuarioId,
        dados.papel,
        dados.conteudo,
        dados.modelo,
        dados.tokensEntrada,
        dados.tokensSaida,
        dados.custoEstimadoCentavos,
        dados.latenciaMs,
        dados.criadoEm,
      ],
    );
    return mapearMensagem(res.rows[0]!);
  }

  async listarMensagens(
    ownerId: number,
    conversaId: number,
    limite = 50,
  ): Promise<MensagemIa[]> {
    const res = await this.conexao.query<{
      id: string | number;
      conversa_id: string | number;
      usuario_id: string | number;
      papel: string;
      conteudo: string;
      modelo: string | null;
      tokens_entrada: string | number | null;
      tokens_saida: string | number | null;
      custo_estimado_centavos: string | number;
      latencia_ms: string | number | null;
      criado_em: string;
    }>(
      `SELECT id, conversa_id, usuario_id, papel, conteudo, modelo,
              tokens_entrada, tokens_saida, custo_estimado_centavos,
              latencia_ms, criado_em
         FROM (
           SELECT id, conversa_id, usuario_id, papel, conteudo, modelo,
                  tokens_entrada, tokens_saida, custo_estimado_centavos,
                  latencia_ms, criado_em
             FROM ia_mensagem
            WHERE usuario_id = $1 AND conversa_id = $2
            ORDER BY criado_em DESC, id DESC
            LIMIT $3
         ) sub
        ORDER BY criado_em ASC, id ASC`,
      [ownerId, conversaId, limite],
    );
    return res.rows.map(mapearMensagem);
  }

  async somarCustoMesCentavos(
    ownerId: number,
    inicioMesIso: string,
    fimMesIso: string,
  ): Promise<number> {
    const res = await this.conexao.query<{ total: string | number }>(
      `SELECT COALESCE(SUM(custo_estimado_centavos), 0) AS total
         FROM ia_mensagem
        WHERE usuario_id = $1
          AND criado_em >= $2
          AND criado_em < $3`,
      [ownerId, inicioMesIso, fimMesIso],
    );
    return Number(res.rows[0]?.total ?? 0);
  }

  async criarProposta(dados: Omit<PropostaHitl, "id">): Promise<PropostaHitl> {
    const res = await this.conexao.query<{
      id: string | number;
      conversa_id: string | number | null;
      usuario_id: string | number;
      acao: string;
      payload_snapshot: Record<string, unknown>;
      payload_hash: string;
      resumo_legivel: string;
      destaque_atencao: boolean;
      status: string;
      chave_idempotencia: string;
      expira_em: string;
      executada_em: string | null;
      criado_em: string;
    }>(
      `INSERT INTO ia_proposta_hitl
         (conversa_id, usuario_id, acao, payload_snapshot, payload_hash,
          resumo_legivel, destaque_atencao, status, chave_idempotencia,
          expira_em, executada_em, criado_em)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id, conversa_id, usuario_id, acao, payload_snapshot, payload_hash,
                 resumo_legivel, destaque_atencao, status, chave_idempotencia,
                 expira_em, executada_em, criado_em`,
      [
        dados.conversaId,
        dados.usuarioId,
        dados.acao,
        JSON.stringify(dados.payloadSnapshot),
        dados.payloadHash,
        dados.resumoLegivel,
        dados.destaqueAtencao,
        dados.status,
        dados.chaveIdempotencia,
        dados.expiraEm,
        dados.executadaEm,
        dados.criadoEm,
      ],
    );
    return mapearProposta(res.rows[0]!);
  }

  async buscarProposta(
    ownerId: number,
    propostaId: number,
  ): Promise<PropostaHitl | null> {
    const res = await this.conexao.query<{
      id: string | number;
      conversa_id: string | number | null;
      usuario_id: string | number;
      acao: string;
      payload_snapshot: Record<string, unknown>;
      payload_hash: string;
      resumo_legivel: string;
      destaque_atencao: boolean;
      status: string;
      chave_idempotencia: string;
      expira_em: string;
      executada_em: string | null;
      criado_em: string;
    }>(
      `SELECT id, conversa_id, usuario_id, acao, payload_snapshot, payload_hash,
              resumo_legivel, destaque_atencao, status, chave_idempotencia,
              expira_em, executada_em, criado_em
         FROM ia_proposta_hitl
        WHERE id = $1 AND usuario_id = $2`,
      [propostaId, ownerId],
    );
    return res.rows[0] ? mapearProposta(res.rows[0]) : null;
  }

  async buscarPropostaPorIdempotencia(
    ownerId: number,
    chaveIdempotencia: string,
  ): Promise<PropostaHitl | null> {
    const res = await this.conexao.query<{
      id: string | number;
      conversa_id: string | number | null;
      usuario_id: string | number;
      acao: string;
      payload_snapshot: Record<string, unknown>;
      payload_hash: string;
      resumo_legivel: string;
      destaque_atencao: boolean;
      status: string;
      chave_idempotencia: string;
      expira_em: string;
      executada_em: string | null;
      criado_em: string;
    }>(
      `SELECT id, conversa_id, usuario_id, acao, payload_snapshot, payload_hash,
              resumo_legivel, destaque_atencao, status, chave_idempotencia,
              expira_em, executada_em, criado_em
         FROM ia_proposta_hitl
        WHERE usuario_id = $1 AND chave_idempotencia = $2`,
      [ownerId, chaveIdempotencia],
    );
    return res.rows[0] ? mapearProposta(res.rows[0]) : null;
  }

  async listarPropostasPorConversa(
    ownerId: number,
    conversaId: number,
  ): Promise<PropostaHitl[]> {
    const res = await this.conexao.query<{
      id: string | number;
      conversa_id: string | number | null;
      usuario_id: string | number;
      acao: string;
      payload_snapshot: Record<string, unknown>;
      payload_hash: string;
      resumo_legivel: string;
      destaque_atencao: boolean;
      status: string;
      chave_idempotencia: string;
      expira_em: string;
      executada_em: string | null;
      criado_em: string;
    }>(
      `SELECT id, conversa_id, usuario_id, acao, payload_snapshot, payload_hash,
              resumo_legivel, destaque_atencao, status, chave_idempotencia,
              expira_em, executada_em, criado_em
         FROM ia_proposta_hitl
        WHERE usuario_id = $1 AND conversa_id = $2
        ORDER BY criado_em ASC, id ASC`,
      [ownerId, conversaId],
    );
    return res.rows.map(mapearProposta);
  }

  async transicionarPropostaPendente(
    ownerId: number,
    propostaId: number,
    novoStatus: Exclude<StatusPropostaHitl, "pendente">,
    executadaEm: string | null,
  ): Promise<PropostaHitl | null> {
    const res = await this.conexao.query<{
      id: string | number;
      conversa_id: string | number | null;
      usuario_id: string | number;
      acao: string;
      payload_snapshot: Record<string, unknown>;
      payload_hash: string;
      resumo_legivel: string;
      destaque_atencao: boolean;
      status: string;
      chave_idempotencia: string;
      expira_em: string;
      executada_em: string | null;
      criado_em: string;
    }>(
      `UPDATE ia_proposta_hitl
          SET status = $3,
              executada_em = $4
        WHERE id = $1
          AND usuario_id = $2
          AND status = 'pendente'
        RETURNING id, conversa_id, usuario_id, acao, payload_snapshot, payload_hash,
                  resumo_legivel, destaque_atencao, status, chave_idempotencia,
                  expira_em, executada_em, criado_em`,
      [propostaId, ownerId, novoStatus, executadaEm],
    );
    return res.rows[0] ? mapearProposta(res.rows[0]) : null;
  }

  async atualizarPayloadPropostaPendente(
    ownerId: number,
    propostaId: number,
    dados: {
      payloadSnapshot: Record<string, unknown>;
      payloadHash: string;
      resumoLegivel: string;
      destaqueAtencao: boolean;
    },
  ): Promise<PropostaHitl | null> {
    const res = await this.conexao.query<{
      id: string | number;
      conversa_id: string | number | null;
      usuario_id: string | number;
      acao: string;
      payload_snapshot: Record<string, unknown>;
      payload_hash: string;
      resumo_legivel: string;
      destaque_atencao: boolean;
      status: string;
      chave_idempotencia: string;
      expira_em: string;
      executada_em: string | null;
      criado_em: string;
    }>(
      `UPDATE ia_proposta_hitl
          SET payload_snapshot = $3::jsonb,
              payload_hash = $4,
              resumo_legivel = $5,
              destaque_atencao = $6
        WHERE id = $1
          AND usuario_id = $2
          AND status = 'pendente'
        RETURNING id, conversa_id, usuario_id, acao, payload_snapshot, payload_hash,
                  resumo_legivel, destaque_atencao, status, chave_idempotencia,
                  expira_em, executada_em, criado_em`,
      [
        propostaId,
        ownerId,
        JSON.stringify(dados.payloadSnapshot),
        dados.payloadHash,
        dados.resumoLegivel,
        dados.destaqueAtencao,
      ],
    );
    return res.rows[0] ? mapearProposta(res.rows[0]) : null;
  }

  async registrarAuditoria(dados: RegistroAuditoriaIa): Promise<void> {
    await this.conexao.query(
      `INSERT INTO ia_auditoria
         (usuario_id, proposta_id, tipo_evento, acao, resumo_payload, resultado, criado_em)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
      [
        dados.usuarioId,
        dados.propostaId,
        dados.tipoEvento,
        dados.acao,
        JSON.stringify(dados.resumoPayload),
        dados.resultado,
        dados.criadoEm,
      ],
    );
  }

  async expurgarAntigos(
    corteIso: string,
    tamanhoLote = 500,
  ): Promise<{ mensagensRemovidas: number; propostasRemovidas: number }> {
    const msgRes = await this.conexao.query(
      `DELETE FROM ia_mensagem
        WHERE id IN (
          SELECT id
            FROM ia_mensagem
           WHERE criado_em < $1
           ORDER BY id ASC
           LIMIT $2
        )`,
      [corteIso, tamanhoLote],
    );
    const propRes = await this.conexao.query(
      `DELETE FROM ia_proposta_hitl
        WHERE id IN (
          SELECT id
            FROM ia_proposta_hitl
           WHERE criado_em < $1
             AND status <> 'pendente'
           ORDER BY id ASC
           LIMIT $2
        )`,
      [corteIso, tamanhoLote],
    );
    return {
      mensagensRemovidas: msgRes.rowCount ?? 0,
      propostasRemovidas: propRes.rowCount ?? 0,
    };
  }
}
