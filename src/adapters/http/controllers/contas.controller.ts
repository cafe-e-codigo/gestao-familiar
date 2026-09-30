/**
 * ContasController — CRUD + saldos derivados (R1): `saldoDisponivelCents` (base
 * pago) e `saldoProjetadoCents` (pago+pendente) vêm prontos do servidor (§8).
 * `?m=` NÃO existe em `/contas` (§5.5); GET só na lista (§8).
 */
import { Controller, Delete, Get, HttpCode, Post, Put } from "@nestjs/common";
import {
  atualizarContaSchema,
  criarContaSchema,
  idParamSchema,
  listaContasQuerySchema,
} from "@orcamento-familiar/contracts";
import type {
  AtualizarConta,
  Conta as ContaDto,
  CriarConta,
  ListaContas,
  ListaContasQuery,
} from "@orcamento-familiar/contracts";
import { ContasCasos } from "../../../application";
import type { Ator } from "../../../application";
import { pagina, paraConta } from "../mappers";
import { AtorParam, ZodBody, ZodParam, ZodQuery } from "../validacao";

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
}
