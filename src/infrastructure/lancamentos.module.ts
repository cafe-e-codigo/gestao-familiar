/** LancamentosModule (SPEC-TECH II §4). */
import { Module } from "@nestjs/common";
import {
  PORTA_CLOCK,
  PORTA_LANCAMENTOS,
  LancamentosCasos,
} from "../application";
import type { Clock, LancamentoRepositorio } from "../application";
import { LancamentosController } from "../adapters/http/controllers/lancamentos.controller";
import { CoreModule } from "./core.module";

@Module({
  imports: [CoreModule],
  controllers: [LancamentosController],
  providers: [
    {
      provide: LancamentosCasos,
      useFactory: (repositorio: LancamentoRepositorio, relogio: Clock) =>
        new LancamentosCasos(repositorio, relogio),
      inject: [PORTA_LANCAMENTOS, PORTA_CLOCK],
    },
  ],
})
export class LancamentosModule {}
