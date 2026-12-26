/**
 * CategoriasController — CRUD (SPEC-TECH II §8). Lista paginada (§5.4);
 * ícone/cor não são contrato (SPEC-UI §2.5).
 */
import { Controller, Delete, Get, HttpCode, Post, Put } from "@nestjs/common";
import {
  atualizarCategoriaSchema,
  criarCategoriaSchema,
  idParamSchema,
  listaCategoriasQuerySchema,
} from "orcamento-familiar-contracts";
import type {
  AtualizarCategoria,
  Categoria as CategoriaDto,
  CriarCategoria,
  ListaCategorias,
  ListaCategoriasQuery,
} from "orcamento-familiar-contracts";
import { CategoriasCasos } from "../../../application/index.js";
import type { Ator } from "../../../application/index.js";
import { pagina, paraCategoria } from "../mappers.js";
import { AtorParam, ZodBody, ZodParam, ZodQuery } from "../validacao.js";

@Controller("categorias")
export class CategoriasController {
  constructor(private readonly casos: CategoriasCasos) {}

  @Get()
  async listar(
    @AtorParam() ator: Ator,
    @ZodQuery(listaCategoriasQuerySchema) query: ListaCategoriasQuery,
  ): Promise<ListaCategorias> {
    const { itens, total } = await this.casos.listar(ator, {
      page: query.page,
      pageSize: query.pageSize,
    });
    return pagina(itens.map(paraCategoria), total, query.page, query.pageSize);
  }

  @Post()
  async criar(
    @AtorParam() ator: Ator,
    @ZodBody(criarCategoriaSchema) dto: CriarCategoria,
  ): Promise<CategoriaDto> {
    return paraCategoria(await this.casos.criar(ator, dto));
  }

  @Put(":id")
  async atualizar(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(atualizarCategoriaSchema) dto: AtualizarCategoria,
  ): Promise<CategoriaDto> {
    return paraCategoria(await this.casos.atualizar(ator, { id: params.id, ...dto }));
  }

  @Delete(":id")
  @HttpCode(204)
  async remover(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<void> {
    await this.casos.remover(ator, params.id);
  }
}
