/**
 * InvestimentosController — Carteira de Investimentos, Operações, Risco Quantitativo e Sincronização.
 */
import { Controller, Delete, Get, HttpCode, Post, Put } from "@nestjs/common";
import {
  atualizarAtivoSchema,
  criarAtivoSchema,
  criarOperacaoSchema,
  idParamSchema,
  listaOperacoesQuerySchema,
  paginacaoQuerySchema,
  riscoQuerySchema,
} from "orcamento-familiar-contracts";
import type {
  AtivoCarteiraDTO,
  AtualizarAtivo,
  CriarAtivo,
  CriarOperacao,
  ListaAtivos,
  ListaOperacoes,
  ListaOperacoesQuery,
  OperacaoInvestimentoDTO,
  RelatorioRisco,
  ResultadoSincronizacao,
  ResumoCarteira,
  RiscoQuery,
} from "orcamento-familiar-contracts";
import type { z } from "zod";
import { InvestimentosCasos } from "../../../application/index.js";
import type {
  AtivoCarteira,
  Ator,
  LinhaOperacaoInvestimento,
} from "../../../application/index.js";
import { pagina } from "../mappers.js";
import { AtorParam, ZodBody, ZodParam, ZodQuery } from "../validacao.js";

type PaginacaoQuery = z.infer<typeof paginacaoQuerySchema>;

function paraAtivoDto(ativo: AtivoCarteira): AtivoCarteiraDTO {
  return {
    id: ativo.id,
    codigo: ativo.codigo,
    nome: ativo.nome,
    classe: ativo.classe,
    indexador: ativo.indexador,
    taxaContratadaBps: ativo.taxaContratadaBps,
    liquidezDias: ativo.liquidezDias,
    dataVencimento: ativo.dataVencimento,
    emissorNome: ativo.emissorNome,
    emissorCnpj: ativo.emissorCnpj,
    cobertoFgc: ativo.cobertoFgc,
    moeda: ativo.moeda,
    precoAtualCentavos: ativo.precoAtualCentavos,
    cotacaoAtualizadaEm: ativo.cotacaoAtualizadaEm,
  };
}

function paraOperacaoDto(linha: LinhaOperacaoInvestimento): OperacaoInvestimentoDTO {
  return {
    id: linha.operacao.id,
    ativoId: linha.operacao.ativoId,
    codigoAtivo: linha.codigoAtivo,
    nomeAtivo: linha.nomeAtivo,
    tipo: linha.operacao.tipo,
    data: linha.operacao.data,
    quantidadeMicro: linha.operacao.quantidadeMicro,
    precoUnitarioCentavos: linha.operacao.precoUnitarioCentavos,
    taxasCentavos: linha.operacao.taxasCentavos,
    valorTotalCentavos: linha.operacao.valorTotalCentavos,
  };
}

@Controller("investimentos")
export class InvestimentosController {
  constructor(private readonly casos: InvestimentosCasos) {}

  @Get("carteira")
  async carteira(@AtorParam() ator: Ator): Promise<ResumoCarteira> {
    return this.casos.obterResumoCarteira(ator);
  }

  @Get("risco")
  async risco(
    @AtorParam() ator: Ator,
    @ZodQuery(riscoQuerySchema) query: RiscoQuery,
  ): Promise<RelatorioRisco> {
    return this.casos.calcularRelatorioRisco(ator, query.janela);
  }

  @Get("ativos")
  async listarAtivos(
    @AtorParam() ator: Ator,
    @ZodQuery(paginacaoQuerySchema) query: PaginacaoQuery,
  ): Promise<ListaAtivos> {
    const { itens, total } = await this.casos.listarAtivos(ator, {
      page: query.page,
      pageSize: query.pageSize,
    });
    return pagina(itens.map(paraAtivoDto), total, query.page, query.pageSize);
  }

  @Post("ativos")
  async criarAtivo(
    @AtorParam() ator: Ator,
    @ZodBody(criarAtivoSchema) dto: CriarAtivo,
  ): Promise<AtivoCarteiraDTO> {
    return paraAtivoDto(await this.casos.criarAtivo(ator, dto));
  }

  @Put("ativos/:id")
  async atualizarAtivo(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(atualizarAtivoSchema) dto: AtualizarAtivo,
  ): Promise<AtivoCarteiraDTO> {
    return paraAtivoDto(await this.casos.atualizarAtivo(ator, params.id, dto));
  }

  @Delete("ativos/:id")
  @HttpCode(204)
  async removerAtivo(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<void> {
    await this.casos.removerAtivo(ator, params.id);
  }

  @Get("operacoes")
  async listarOperacoes(
    @AtorParam() ator: Ator,
    @ZodQuery(listaOperacoesQuerySchema) query: ListaOperacoesQuery,
  ): Promise<ListaOperacoes> {
    const { itens, total } = await this.casos.listarOperacoes(ator, {
      page: query.page,
      pageSize: query.pageSize,
      ordem: query.order,
      ativoId: query.ativoId,
      tipo: query.tipo,
      dataInicio: query.dataInicio,
      dataFim: query.dataFim,
    });
    return pagina(itens.map(paraOperacaoDto), total, query.page, query.pageSize);
  }

  @Post("operacoes")
  async criarOperacao(
    @AtorParam() ator: Ator,
    @ZodBody(criarOperacaoSchema) dto: CriarOperacao,
  ): Promise<OperacaoInvestimentoDTO> {
    return paraOperacaoDto(await this.casos.criarOperacao(ator, dto));
  }

  @Delete("operacoes/:id")
  @HttpCode(204)
  async removerOperacao(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<void> {
    await this.casos.removerOperacao(ator, params.id);
  }

  @Post("sincronizar")
  @HttpCode(200)
  async sincronizar(@AtorParam() ator: Ator): Promise<ResultadoSincronizacao> {
    return this.casos.sincronizarDadosMercado(ator);
  }
}
