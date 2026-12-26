/** RelatoriosModule (SPEC-TECH II §4) — leitura pura, sem escrita. */
import { Module } from "@nestjs/common";
import { PORTA_CLOCK, PORTA_LANCAMENTOS, RelatoriosCasos } from "../application/index.js";
import type { Clock, LancamentoRepositorio } from "../application/index.js";
import { RelatoriosController } from "../adapters/http/controllers/relatorios.controller.js";
import { CoreModule } from "./core.module.js";

@Module({
  imports: [CoreModule],
  controllers: [RelatoriosController],
  providers: [
    {
      provide: RelatoriosCasos,
      useFactory: (repositorio: LancamentoRepositorio, relogio: Clock) =>
        new RelatoriosCasos(repositorio, relogio),
      inject: [PORTA_LANCAMENTOS, PORTA_CLOCK],
    },
  ],
})
export class RelatoriosModule {}
