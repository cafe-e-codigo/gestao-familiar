/** ContasModule (SPEC-TECH II §4). */
import { Module } from "@nestjs/common";
import { PORTA_CLOCK, PORTA_CONTAS, ContasCasos } from "../application";
import type { Clock, ContaRepositorio } from "../application";
import { ContasController } from "../adapters/http/controllers/contas.controller";
import { CoreModule } from "./core.module";

@Module({
  imports: [CoreModule],
  controllers: [ContasController],
  providers: [
    {
      provide: ContasCasos,
      useFactory: (repositorio: ContaRepositorio, relogio: Clock) =>
        new ContasCasos(repositorio, relogio),
      inject: [PORTA_CONTAS, PORTA_CLOCK],
    },
  ],
})
export class ContasModule {}
