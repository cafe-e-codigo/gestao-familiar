/**
 * Repositórios PostgreSQL da Carteira de Investimentos e Séries de Mercado.
 * Sempre filtra por `usuario_id` (ADR-04) e converte BIGINT/COUNT/SUM com `Number(...)`.
 */
import { AtivoCarteira, NaoEncontradoError, OperacaoInvestimento } from "../../application/index.js";
import type {
  CarteiraRepositorio,
  ClasseAtivo,
  FiltroOperacoesInvestimento,
  IndexadorAtivo,
  LinhaOperacaoInvestimento,
  MoedaAtivo,
  Paginacao,
  PontoSerieMercado,
  SerieMercadoRepositorio,
  TipoOperacaoInvestimento,
} from "../../application/index.js";
import type { Conexao } from "./conexao.js";
import { erroDeExclusao, erroDeInsercao } from "./erros-postgres.js";

interface RowAtivoCarteira {
  id: number | string;
  usuario_id: number | string;
  codigo: string;
  nome: string;
  classe: ClasseAtivo;
  indexador: IndexadorAtivo;
  taxa_contratada_bps: number | string;
  liquidez_dias: number | string;
  data_vencimento: string | null;
  emissor_nome: string | null;
  emissor_cnpj: string | null;
  coberto_fgc: boolean;
  moeda: MoedaAtivo;
  preco_atual_centavos: number | string | null;
  cotacao_atualizada_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

interface RowOperacaoInvestimento {
  id: number | string;
  usuario_id: number | string;
  ativo_id: number | string;
  tipo: TipoOperacaoInvestimento;
  data: string;
  quantidade_micro: number | string;
  preco_unitario_centavos: number | string;
  taxas_centavos: number | string;
  valor_total_centavos: number | string;
  criado_em: string;
  atualizado_em: string;
  codigo_ativo?: string;
  nome_ativo?: string;
}

function mapearAtivo(row: RowAtivoCarteira): AtivoCarteira {
  return AtivoCarteira.restaurar({
    id: Number(row.id),
    usuarioId: Number(row.usuario_id),
    codigo: row.codigo,
    nome: row.nome,
    classe: row.classe,
    indexador: row.indexador,
    taxaContratadaBps: Number(row.taxa_contratada_bps),
    liquidezDias: Number(row.liquidez_dias),
    dataVencimento: row.data_vencimento,
    emissorNome: row.emissor_nome,
    emissorCnpj: row.emissor_cnpj,
    cobertoFgc: Boolean(row.coberto_fgc),
    moeda: row.moeda,
    precoAtualCentavos:
      row.preco_atual_centavos !== null ? Number(row.preco_atual_centavos) : null,
    cotacaoAtualizadaEm: row.cotacao_atualizada_em,
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  });
}

function mapearOperacao(row: RowOperacaoInvestimento): OperacaoInvestimento {
  return OperacaoInvestimento.restaurar({
    id: Number(row.id),
    usuarioId: Number(row.usuario_id),
    ativoId: Number(row.ativo_id),
    tipo: row.tipo,
    data: row.data,
    quantidadeMicro: Number(row.quantidade_micro),
    precoUnitarioCentavos: Number(row.preco_unitario_centavos),
    taxasCentavos: Number(row.taxas_centavos),
    valorTotalCentavos: Number(row.valor_total_centavos),
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  });
}

function recuarMesesInicio(dataReferencia: string, meses: number): string {
  const [ano, mes, dia] = dataReferencia.split("-").map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1 - meses, dia));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export class CarteiraRepositorioPostgres implements CarteiraRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async inserirAtivo(ativo: AtivoCarteira): Promise<number> {
    try {
      const res = await this.conexao.query<{ id: number | string }>(
        `INSERT INTO ativo_carteira (
           usuario_id, codigo, nome, classe, indexador, taxa_contratada_bps,
           liquidez_dias, data_vencimento, emissor_nome, emissor_cnpj,
           coberto_fgc, moeda, preco_atual_centavos, cotacao_atualizada_em,
           criado_em, atualizado_em
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         RETURNING id`,
        [
          ativo.usuarioId,
          ativo.codigo,
          ativo.nome,
          ativo.classe,
          ativo.indexador,
          ativo.taxaContratadaBps,
          ativo.liquidezDias,
          ativo.dataVencimento,
          ativo.emissorNome,
          ativo.emissorCnpj,
          ativo.cobertoFgc,
          ativo.moeda,
          ativo.precoAtualCentavos,
          ativo.cotacaoAtualizadaEm,
          ativo.criadoEm,
          ativo.atualizadoEm,
        ],
      );
      return Number(res.rows[0].id);
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscarAtivo(ownerId: number, id: number): Promise<AtivoCarteira | null> {
    const res = await this.conexao.query<RowAtivoCarteira>(
      `SELECT * FROM ativo_carteira WHERE id = $1 AND usuario_id = $2`,
      [id, ownerId],
    );
    return res.rows[0] ? mapearAtivo(res.rows[0]) : null;
  }

  async buscarAtivoPorCodigo(ownerId: number, codigo: string): Promise<AtivoCarteira | null> {
    const res = await this.conexao.query<RowAtivoCarteira>(
      `SELECT * FROM ativo_carteira WHERE usuario_id = $1 AND codigo = $2`,
      [ownerId, codigo.trim().toUpperCase()],
    );
    return res.rows[0] ? mapearAtivo(res.rows[0]) : null;
  }

  async atualizarAtivo(ativo: AtivoCarteira): Promise<void> {
    try {
      const res = await this.conexao.query(
        `UPDATE ativo_carteira
         SET codigo = $1,
             nome = $2,
             classe = $3,
             indexador = $4,
             taxa_contratada_bps = $5,
             liquidez_dias = $6,
             data_vencimento = $7,
             emissor_nome = $8,
             emissor_cnpj = $9,
             coberto_fgc = $10,
             moeda = $11,
             preco_atual_centavos = $12,
             cotacao_atualizada_em = $13,
             atualizado_em = $14
         WHERE id = $15 AND usuario_id = $16`,
        [
          ativo.codigo,
          ativo.nome,
          ativo.classe,
          ativo.indexador,
          ativo.taxaContratadaBps,
          ativo.liquidezDias,
          ativo.dataVencimento,
          ativo.emissorNome,
          ativo.emissorCnpj,
          ativo.cobertoFgc,
          ativo.moeda,
          ativo.precoAtualCentavos,
          ativo.cotacaoAtualizadaEm,
          ativo.atualizadoEm,
          ativo.id,
          ativo.usuarioId,
        ],
      );
      if (res.rowCount === 0) {
        throw new NaoEncontradoError("Ativo");
      }
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeInsercao(erro);
    }
  }

  async removerAtivo(ownerId: number, id: number): Promise<void> {
    try {
      const res = await this.conexao.query(
        `DELETE FROM ativo_carteira WHERE id = $1 AND usuario_id = $2`,
        [id, ownerId],
      );
      if (res.rowCount === 0) {
        throw new NaoEncontradoError("Ativo");
      }
    } catch (erro) {
      if (erro instanceof NaoEncontradoError) throw erro;
      throw erroDeExclusao(erro, "Ativo");
    }
  }

  async listarAtivos(
    ownerId: number,
    paginacao: Paginacao,
  ): Promise<{ itens: AtivoCarteira[]; total: number }> {
    const countRes = await this.conexao.query<{ total: string | number }>(
      `SELECT COUNT(*) AS total FROM ativo_carteira WHERE usuario_id = $1`,
      [ownerId],
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const offset = (paginacao.page - 1) * paginacao.pageSize;

    const res = await this.conexao.query<RowAtivoCarteira>(
      `SELECT *
       FROM ativo_carteira
       WHERE usuario_id = $1
       ORDER BY codigo ASC, id ASC
       LIMIT $2 OFFSET $3`,
      [ownerId, paginacao.pageSize, offset],
    );

    return {
      itens: res.rows.map(mapearAtivo),
      total,
    };
  }

  async listarTodosAtivos(ownerId: number): Promise<AtivoCarteira[]> {
    const res = await this.conexao.query<RowAtivoCarteira>(
      `SELECT * FROM ativo_carteira WHERE usuario_id = $1 ORDER BY codigo ASC, id ASC`,
      [ownerId],
    );
    return res.rows.map(mapearAtivo);
  }

  async inserirOperacao(operacao: OperacaoInvestimento): Promise<number> {
    try {
      const res = await this.conexao.query<{ id: number | string }>(
        `INSERT INTO operacao_investimento (
           usuario_id, ativo_id, tipo, data, quantidade_micro,
           preco_unitario_centavos, taxas_centavos, valor_total_centavos,
           criado_em, atualizado_em
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING id`,
        [
          operacao.usuarioId,
          operacao.ativoId,
          operacao.tipo,
          operacao.data,
          operacao.quantidadeMicro,
          operacao.precoUnitarioCentavos,
          operacao.taxasCentavos,
          operacao.valorTotalCentavos,
          operacao.criadoEm,
          operacao.atualizadoEm,
        ],
      );
      return Number(res.rows[0].id);
    } catch (erro) {
      throw erroDeInsercao(erro);
    }
  }

  async buscarOperacao(ownerId: number, id: number): Promise<OperacaoInvestimento | null> {
    const res = await this.conexao.query<RowOperacaoInvestimento>(
      `SELECT * FROM operacao_investimento WHERE id = $1 AND usuario_id = $2`,
      [id, ownerId],
    );
    return res.rows[0] ? mapearOperacao(res.rows[0]) : null;
  }

  async removerOperacao(ownerId: number, id: number): Promise<void> {
    const res = await this.conexao.query(
      `DELETE FROM operacao_investimento WHERE id = $1 AND usuario_id = $2`,
      [id, ownerId],
    );
    if (res.rowCount === 0) {
      throw new NaoEncontradoError("Operação");
    }
  }

  async listarOperacoes(
    filtro: FiltroOperacoesInvestimento,
  ): Promise<{ itens: LinhaOperacaoInvestimento[]; total: number }> {
    const condicoes: string[] = ["o.usuario_id = $1"];
    const params: unknown[] = [filtro.ownerId];

    if (filtro.ativoId !== undefined) {
      params.push(filtro.ativoId);
      condicoes.push(`o.ativo_id = $${params.length}`);
    }
    if (filtro.tipo !== undefined) {
      params.push(filtro.tipo);
      condicoes.push(`o.tipo = $${params.length}`);
    }
    if (filtro.dataInicio !== undefined) {
      params.push(filtro.dataInicio);
      condicoes.push(`o.data >= $${params.length}`);
    }
    if (filtro.dataFim !== undefined) {
      params.push(filtro.dataFim);
      condicoes.push(`o.data <= $${params.length}`);
    }

    const where = condicoes.join(" AND ");
    const countRes = await this.conexao.query<{ total: string | number }>(
      `SELECT COUNT(*) AS total FROM operacao_investimento o WHERE ${where}`,
      params,
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const direcao = filtro.ordem === "data_asc" ? "ASC" : "DESC";
    const offset = (filtro.page - 1) * filtro.pageSize;
    const paramsLista = [...params, filtro.pageSize, offset];

    const res = await this.conexao.query<RowOperacaoInvestimento>(
      `SELECT o.*, a.codigo AS codigo_ativo, a.nome AS nome_ativo
       FROM operacao_investimento o
       JOIN ativo_carteira a ON a.id = o.ativo_id AND a.usuario_id = o.usuario_id
       WHERE ${where}
       ORDER BY o.data ${direcao}, o.id ${direcao}
       LIMIT $${paramsLista.length - 1} OFFSET $${paramsLista.length}`,
      paramsLista,
    );

    return {
      itens: res.rows.map((row) => ({
        operacao: mapearOperacao(row),
        codigoAtivo: row.codigo_ativo ?? "",
        nomeAtivo: row.nome_ativo ?? "",
      })),
      total,
    };
  }

  async listarTodasOperacoes(ownerId: number): Promise<OperacaoInvestimento[]> {
    const res = await this.conexao.query<RowOperacaoInvestimento>(
      `SELECT * FROM operacao_investimento WHERE usuario_id = $1 ORDER BY data ASC, id ASC`,
      [ownerId],
    );
    return res.rows.map(mapearOperacao);
  }

  async obterCustoVidaMensalMedioCents(
    ownerId: number,
    dataReferencia: string,
  ): Promise<number> {
    const dataInicio = recuarMesesInicio(dataReferencia, 3);
    const res = await this.conexao.query<{ comp: string; total: string | number }>(
      `SELECT substr(data, 1, 7) AS comp, SUM(valor_centavos) AS total
       FROM lancamento
       WHERE usuario_id = $1
         AND tipo = 'saida'
         AND data >= $2
         AND data <= $3
       GROUP BY substr(data, 1, 7)`,
      [ownerId, dataInicio, dataReferencia],
    );

    if (res.rows.length === 0) {
      return 0;
    }

    let soma = 0;
    for (const row of res.rows) {
      soma += Number(row.total);
    }
    return Math.round(soma / res.rows.length);
  }
}

export class SerieMercadoRepositorioPostgres implements SerieMercadoRepositorio {
  constructor(private readonly conexao: Conexao) {}

  async salvarPontos(
    fonte: string,
    codigo: string,
    pontos: readonly PontoSerieMercado[],
    atualizadoEmIso: string,
  ): Promise<void> {
    if (pontos.length === 0) return;

    const porData = new Map<string, number>();
    for (const ponto of pontos) {
      if (Number.isFinite(ponto.valorNum)) {
        porData.set(ponto.data, ponto.valorNum);
      }
    }
    if (porData.size === 0) return;

    const fontes: string[] = [];
    const codigos: string[] = [];
    const datas: string[] = [];
    const valores: number[] = [];
    const atualizados: string[] = [];

    for (const [data, valorNum] of porData.entries()) {
      fontes.push(fonte);
      codigos.push(codigo.toUpperCase());
      datas.push(data);
      valores.push(valorNum);
      atualizados.push(atualizadoEmIso);
    }

    await this.conexao.query(
      `INSERT INTO serie_mercado_diaria (fonte, codigo, data, valor_num, atualizado_em)
       SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::double precision[], $5::text[])
       ON CONFLICT (fonte, codigo, data)
       DO UPDATE SET
         valor_num = EXCLUDED.valor_num,
         atualizado_em = EXCLUDED.atualizado_em`,
      [fontes, codigos, datas, valores, atualizados],
    );
  }

  async buscarSerie(
    codigo: string,
    dataInicio: string,
    dataFim: string,
  ): Promise<PontoSerieMercado[]> {
    const res = await this.conexao.query<{ data: string; valor_num: number | string }>(
      `SELECT DISTINCT ON (data) data, valor_num
       FROM serie_mercado_diaria
       WHERE codigo = $1 AND data >= $2 AND data <= $3
       ORDER BY data ASC, atualizado_em DESC`,
      [codigo.toUpperCase(), dataInicio, dataFim],
    );
    return res.rows.map((r) => ({
      data: r.data,
      valorNum: Number(r.valor_num),
    }));
  }

  async buscarSeries(
    codigos: readonly string[],
    dataInicio: string,
    dataFim: string,
  ): Promise<Map<string, PontoSerieMercado[]>> {
    const mapa = new Map<string, PontoSerieMercado[]>();
    if (codigos.length === 0) return mapa;

    const normalizados = [...new Set(codigos.map((c) => c.toUpperCase()))];
    for (const codigo of normalizados) {
      mapa.set(codigo, []);
    }

    const res = await this.conexao.query<{
      codigo: string;
      data: string;
      valor_num: number | string;
    }>(
      `SELECT DISTINCT ON (codigo, data) codigo, data, valor_num
       FROM serie_mercado_diaria
       WHERE codigo = ANY($1::text[]) AND data >= $2 AND data <= $3
       ORDER BY codigo ASC, data ASC, atualizado_em DESC`,
      [normalizados, dataInicio, dataFim],
    );

    for (const row of res.rows) {
      const lista = mapa.get(row.codigo) ?? [];
      lista.push({ data: row.data, valorNum: Number(row.valor_num) });
      mapa.set(row.codigo, lista);
    }

    return mapa;
  }
}
