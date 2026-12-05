/** LancamentosModule (SPEC-TECH II §4). */
import { Module } from "@nestjs/common";
import {
  PORTA_CATEGORIAS,
  PORTA_CLOCK,
  PORTA_CONTAS,
  PORTA_LANCAMENTOS,
  LancamentosCasos,
} from "../application";
import type {
  CategoriaRepositorio,
  Clock,
  ContaRepositorio,
  LancamentoRepositorio,
} from "../application";
import { LancamentosController } from "../adapters/http/controllers/lancamentos.controller";
import { CoreModule } from "./core.module";

@Module({
  imports: [CoreModule],
  controllers: [LancamentosController],
  providers: [
    {
      provide: LancamentosCasos,
      useFactory: (
        repositorio: LancamentoRepositorio,
        contas: ContaRepositorio,
        categorias: CategoriaRepositorio,
        relogio: Clock,
      ) => new LancamentosCasos(repositorio, contas, categorias, relogio),
      inject: [PORTA_LANCAMENTOS, PORTA_CONTAS, PORTA_CATEGORIAS, PORTA_CLOCK],
    },
  ],
})
export class LancamentosModule {}
