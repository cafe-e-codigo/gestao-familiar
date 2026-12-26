/**
 * CartoesController — CRUD completo de cartões de crédito + consulta/pagamento
 * de faturas + importação de faturas (.pdf / .xlsx) em 2 etapas (prévia → confirmar).
 */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  atualizarCartaoSchema,
  cartaoCompetenciaParamSchema,
  confirmarImportacaoSchema,
  criarCartaoSchema,
  faturaQuerySchema,
  idParamSchema,
  listaCartoesQuerySchema,
  pagarFaturaSchema,
  previaImportacaoBodySchema,
} from "orcamento-familiar-contracts";
import type {
  AtualizarCartao,
  Cartao as CartaoDto,
  ConfirmarImportacao,
  CriarCartao,
  FaturaQuery,
  FaturaResumo,
  ListaCartoes,
  ListaCartoesQuery,
  PagarFatura,
  PreviaImportacaoBody,
  PreviaImportacaoResposta,
  ResultadoImportacao,
} from "orcamento-familiar-contracts";
import { CartoesCasos, RegraDeNegocioError } from "../../../application/index.js";
import type { Ator } from "../../../application/index.js";
import { pagina, paraCartao, paraFatura } from "../mappers.js";
import { AtorParam, ZodBody, ZodParam, ZodQuery } from "../validacao.js";

@Controller("cartoes")
export class CartoesController {
  constructor(private readonly casos: CartoesCasos) {}

  @Get()
  async listar(
    @AtorParam() ator: Ator,
    @ZodQuery(listaCartoesQuerySchema) query: ListaCartoesQuery,
  ): Promise<ListaCartoes> {
    const { itens, total } = await this.casos.listar(ator, {
      page: query.page,
      pageSize: query.pageSize,
    });
    return pagina(itens.map(paraCartao), total, query.page, query.pageSize);
  }

  @Post()
  async criar(
    @AtorParam() ator: Ator,
    @ZodBody(criarCartaoSchema) dto: CriarCartao,
  ): Promise<CartaoDto> {
    return paraCartao(await this.casos.criar(ator, dto));
  }

  @Put(":id")
  async atualizar(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(atualizarCartaoSchema) dto: AtualizarCartao,
  ): Promise<CartaoDto> {
    return paraCartao(await this.casos.atualizar(ator, { id: params.id, ...dto }));
  }

  @Delete(":id")
  @HttpCode(204)
  async remover(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<void> {
    await this.casos.remover(ator, params.id);
  }

  @Get(":id/fatura")
  async fatura(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodQuery(faturaQuerySchema) query: FaturaQuery,
  ): Promise<FaturaResumo> {
    return paraFatura(await this.casos.fatura(ator, params.id, query.m));
  }

  @Post(":id/faturas/:m/pagar")
  @HttpCode(200)
  async pagarFatura(
    @AtorParam() ator: Ator,
    @ZodParam(cartaoCompetenciaParamSchema) params: { id: number; m: string },
    @ZodBody(pagarFaturaSchema) dto: PagarFatura,
  ): Promise<FaturaResumo> {
    return paraFatura(
      await this.casos.pagarFatura(ator, params.id, params.m, dto.contaPagamentoId),
    );
  }

  @Post(":id/faturas/:m/desfazer-pagamento")
  @HttpCode(200)
  async desfazerPagamentoFatura(
    @AtorParam() ator: Ator,
    @ZodParam(cartaoCompetenciaParamSchema) params: { id: number; m: string },
  ): Promise<FaturaResumo> {
    return paraFatura(
      await this.casos.desfazerPagamentoFatura(ator, params.id, params.m),
    );
  }

  @Post(":id/importacoes/previa")
  @HttpCode(200)
  @UseInterceptors(FileInterceptor("arquivo", { limits: { fileSize: 10 * 1024 * 1024 } }))
  async previaImportacao(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(previaImportacaoBodySchema) dto: PreviaImportacaoBody,
    @UploadedFile() arquivo?: { originalname?: string; buffer?: Buffer },
  ): Promise<PreviaImportacaoResposta> {
    if (!arquivo || !arquivo.buffer) {
      throw new RegraDeNegocioError("Envie o arquivo .pdf ou .xlsx da fatura");
    }
    return this.casos.previaImportacao(ator, params.id, {
      competencia: dto.competencia,
      arquivoNome: arquivo.originalname || "fatura",
      buffer: arquivo.buffer,
      senhaPdf: dto.senhaPdf || undefined,
      mapeamento: {
        aba: dto.aba || undefined,
        colunaData: dto.colunaData || undefined,
        colunaDescricao: dto.colunaDescricao || undefined,
        colunaValor: dto.colunaValor || undefined,
        colunaParcela: dto.colunaParcela || undefined,
        colunaTipoCartao: dto.colunaTipoCartao || undefined,
        colunaNumCartao: dto.colunaNumCartao || undefined,
      },
    });
  }

  @Post(":id/importacoes/confirmar")
  async confirmarImportacao(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(confirmarImportacaoSchema) dto: ConfirmarImportacao,
  ): Promise<ResultadoImportacao> {
    return this.casos.confirmarImportacao(ator, params.id, dto);
  }
}
