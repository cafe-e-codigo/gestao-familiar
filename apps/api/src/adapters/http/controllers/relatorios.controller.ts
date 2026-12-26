/**
 * RelatoriosController — `GET /relatorios/resumo?m=` (§8): leitura pura,
 * shape P0; sem `m` o mês vem do Clock do domínio (§5.5).
 */
import { Controller, Get } from "@nestjs/common";
import { resumoQuerySchema } from "orcamento-familiar-contracts";
import type { GraficosResumo, Resumo, ResumoQuery } from "orcamento-familiar-contracts";
import { RelatoriosCasos } from "../../../application/index.js";
import type { Ator } from "../../../application/index.js";
import { paraResumo } from "../mappers.js";
import { AtorParam, ZodQuery } from "../validacao.js";

@Controller("relatorios")
export class RelatoriosController {
  constructor(private readonly casos: RelatoriosCasos) {}

  @Get("resumo")
  async resumo(
    @AtorParam() ator: Ator,
    @ZodQuery(resumoQuerySchema) query: ResumoQuery,
  ): Promise<Resumo> {
    return paraResumo(await this.casos.resumo(ator, query.m, query.contaId));
  }

  @Get("graficos")
  async graficos(
    @AtorParam() ator: Ator,
    @ZodQuery(resumoQuerySchema) query: ResumoQuery,
  ): Promise<GraficosResumo> {
    return this.casos.graficos(ator, query.m, query.contaId);
  }
}
