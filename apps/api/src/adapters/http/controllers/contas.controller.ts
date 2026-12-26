/**
 * ContasController — CRUD + saldos derivados (R1): `saldoDisponivelCents` (base
 * pago) e `saldoProjetadoCents` (pago+pendente) vêm prontos do servidor (§8).
 * `?m=` NÃO existe em `/contas` (§5.5); GET só na lista (§8).
 */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import {
  atualizarContaSchema,
  confirmarImportacaoExtratoSchema,
  criarContaSchema,
  exportarExtratoQuerySchema,
  extratoContaQuerySchema,
  idParamSchema,
  listaContasQuerySchema,
} from "orcamento-familiar-contracts";
import type {
  AtualizarConta,
  ConfirmarImportacaoExtrato,
  Conta as ContaDto,
  CriarConta,
  ExportarExtratoQuery,
  ExtratoConta,
  ExtratoContaQuery,
  ListaContas,
  ListaContasQuery,
  PreviaImportacaoExtrato,
  ResultadoImportacaoExtrato,
} from "orcamento-familiar-contracts";
import { ContasCasos, RegraDeNegocioError } from "../../../application/index.js";
import type { Ator } from "../../../application/index.js";
import { pagina, paraConta, paraExtratoConta } from "../mappers.js";
import { AtorParam, ZodBody, ZodParam, ZodQuery } from "../validacao.js";

@Controller("contas")
export class ContasController {
  constructor(private readonly casos: ContasCasos) {}

  @Get()
  async listar(
    @AtorParam() ator: Ator,
    @ZodQuery(listaContasQuerySchema) query: ListaContasQuery,
  ): Promise<ListaContas> {
    const { itens, total } = await this.casos.listar(ator, {
      page: query.page,
      pageSize: query.pageSize,
    });
    return pagina(itens.map(paraConta), total, query.page, query.pageSize);
  }

  @Post()
  async criar(
    @AtorParam() ator: Ator,
    @ZodBody(criarContaSchema) dto: CriarConta,
  ): Promise<ContaDto> {
    return paraConta(await this.casos.criar(ator, dto));
  }

  @Put(":id")
  async atualizar(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(atualizarContaSchema) dto: AtualizarConta,
  ): Promise<ContaDto> {
    return paraConta(await this.casos.atualizar(ator, { id: params.id, ...dto }));
  }

  @Delete(":id")
  @HttpCode(204)
  async remover(@AtorParam() ator: Ator, @ZodParam(idParamSchema) params: { id: number }): Promise<void> {
    await this.casos.remover(ator, params.id);
  }

  @Get(":id/extrato")
  async extrato(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodQuery(extratoContaQuerySchema) query: ExtratoContaQuery,
  ): Promise<ExtratoConta> {
    return paraExtratoConta(
      await this.casos.extrato(ator, {
        contaId: params.id,
        m: query.m,
        dataInicio: query.dataInicio,
        dataFim: query.dataFim,
        status: query.status,
        tipo: query.tipo,
      }),
    );
  }

  @Get(":id/extrato/exportar")
  async exportarExtrato(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodQuery(exportarExtratoQuerySchema) query: ExportarExtratoQuery,
    @Res() resposta: Response,
  ): Promise<void> {
    const arquivo = await this.casos.exportarExtrato(
      ator,
      {
        contaId: params.id,
        m: query.m,
        dataInicio: query.dataInicio,
        dataFim: query.dataFim,
        status: query.status,
        tipo: query.tipo,
      },
      query.formato,
    );
    resposta.setHeader("Content-Type", arquivo.contentType);
    resposta.setHeader("Content-Disposition", `attachment; filename="${arquivo.nomeArquivo}"`);
    resposta.setHeader("Cache-Control", "no-store");
    resposta.setHeader("X-Content-Type-Options", "nosniff");
    resposta.send(arquivo.buffer);
  }

  @Post(":id/extrato/importacoes/previa")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("arquivo", { limits: { fileSize: 10 * 1024 * 1024 } }))
  async previaImportacaoExtrato(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @UploadedFile() arquivo?: { originalname?: string; buffer?: Buffer },
  ): Promise<PreviaImportacaoExtrato> {
    if (!arquivo || !arquivo.buffer) {
      throw new RegraDeNegocioError("Envie o arquivo .ofx, .csv ou .xlsx do extrato");
    }
    return this.casos.previaImportacaoExtrato(ator, params.id, {
      nome: arquivo.originalname || "extrato",
      buffer: arquivo.buffer,
    });
  }

  @Post(":id/extrato/importacoes/confirmar")
  @HttpCode(200)
  async confirmarImportacaoExtrato(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(confirmarImportacaoExtratoSchema) dto: ConfirmarImportacaoExtrato,
  ): Promise<ResultadoImportacaoExtrato> {
    return this.casos.confirmarImportacaoExtrato(ator, params.id, dto);
  }
}
