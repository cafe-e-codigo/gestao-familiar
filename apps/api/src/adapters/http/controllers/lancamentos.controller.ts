/**
 * LancamentosController — CRUD + transições pagar/desfazer-pagamento (§8).
 * PUT/DELETE de pago = 409 `lancamento-pago` (R2-amend — regra do domínio).
 * `chave_dedup`/`status`/`pagoEm` nunca são entrada (`.strict()`, §5.6).
 */
import { Controller, Delete, Get, HttpCode, Post, Put } from "@nestjs/common";
import {
  atualizarLancamentoSchema,
  criarLancamentoSchema,
  excluirLancamentoQuerySchema,
  idParamSchema,
  listaLancamentosQuerySchema,
  pagarLancamentoBodySchema,
} from "orcamento-familiar-contracts";
import type {
  AtualizarLancamento,
  CriarLancamento,
  ExcluirLancamentoQuery,
  LancamentoLista as LancamentoDto,
  ListaLancamentos,
  ListaLancamentosQuery,
  PagarLancamentoBody,
} from "orcamento-familiar-contracts";
import { LancamentosCasos } from "../../../application/index.js";
import type { Ator } from "../../../application/index.js";
import { pagina, paraLancamento } from "../mappers.js";
import {
  AtorParam,
  ZodBody,
  ZodBodyOpcional,
  ZodParam,
  ZodQuery,
} from "../validacao.js";

@Controller("lancamentos")
export class LancamentosController {
  constructor(private readonly casos: LancamentosCasos) {}

  @Get()
  async listar(
    @AtorParam() ator: Ator,
    @ZodQuery(listaLancamentosQuerySchema) query: ListaLancamentosQuery,
  ): Promise<ListaLancamentos> {
    const { itens, total } = await this.casos.listar(ator, {
      page: query.page,
      pageSize: query.pageSize,
      ordem: query.order,
      status: query.status,
      tipo: query.tipo,
      m: query.m,
      contaId: query.contaId,
      incluirItensCartao: query.incluirItensCartao === "true",
    });
    return pagina(itens.map(paraLancamento), total, query.page, query.pageSize);
  }

  @Post()
  async criar(
    @AtorParam() ator: Ator,
    @ZodBody(criarLancamentoSchema) dto: CriarLancamento,
  ): Promise<LancamentoDto> {
    return paraLancamento(
      await this.casos.criar(ator, {
        ...this.cmd(dto),
        jaPago: dto.jaPago,
        repeticao: dto.repeticao,
        quantidadeRepeticoes: dto.quantidadeRepeticoes,
        modoValorParcelado: dto.modoValorParcelado,
      }),
    );
  }

  @Put(":id")
  async atualizar(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(atualizarLancamentoSchema) dto: AtualizarLancamento,
  ): Promise<LancamentoDto> {
    return paraLancamento(await this.casos.atualizar(ator, params.id, this.cmd(dto), dto.escopo));
  }

  @Delete(":id")
  @HttpCode(204)
  async remover(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodQuery(excluirLancamentoQuerySchema) query: ExcluirLancamentoQuery,
  ): Promise<void> {
    await this.casos.remover(ator, params.id, query.escopo);
  }

  @Post(":id/pagar")
  @HttpCode(200)
  async pagar(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBodyOpcional(pagarLancamentoBodySchema) body: PagarLancamentoBody,
  ): Promise<LancamentoDto> {
    return paraLancamento(await this.casos.pagar(ator, params.id, body.pagoEm));
  }

  @Post(":id/desfazer-pagamento")
  @HttpCode(200)
  async desfazerPagamento(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<LancamentoDto> {
    return paraLancamento(await this.casos.desfazerPagamento(ator, params.id));
  }

  /** DTO do contrato → comando imutável (§5.1-2). */
  private cmd(dto: CriarLancamento): {
    contaId: number;
    categoriaId: number;
    tipo: CriarLancamento["tipo"];
    descricao: string;
    valorCents: number;
    data: string;
    dataVencimento: string;
    contaDestinoId: number | null;
  } {
    return {
      contaId: dto.contaId,
      categoriaId: dto.categoriaId,
      tipo: dto.tipo,
      descricao: dto.descricao,
      valorCents: dto.valorCents,
      data: dto.data,
      dataVencimento: dto.dataVencimento ?? dto.data,
      contaDestinoId: dto.contaDestinoId ?? null,
    };
  }
}
