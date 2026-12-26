/** ContasModule (SPEC-TECH II §4). */
import { Module } from "@nestjs/common";
import {
  PORTA_CATEGORIAS,
  PORTA_CLOCK,
  PORTA_CONTAS,
  PORTA_EXPORTADOR_EXTRATO,
  PORTA_EXTRATOR_EXTRATO,
  ContasCasos,
} from "../application/index.js";
import type {
  CategoriaRepositorio,
  Clock,
  ContaRepositorio,
  ExportadorExtrato,
  ExtratorExtrato,
} from "../application/index.js";
import { ContasController } from "../adapters/http/controllers/contas.controller.js";
import { CoreModule } from "./core.module.js";

@Module({
  imports: [CoreModule],
  controllers: [ContasController],
  providers: [
    {
      provide: ContasCasos,
      useFactory: (
        repositorio: ContaRepositorio,
        relogio: Clock,
        exportador: ExportadorExtrato,
        extrator: ExtratorExtrato,
        categorias: CategoriaRepositorio,
      ) => new ContasCasos(repositorio, relogio, exportador, extrator, categorias),
      inject: [
        PORTA_CONTAS,
        PORTA_CLOCK,
        PORTA_EXPORTADOR_EXTRATO,
        PORTA_EXTRATOR_EXTRATO,
        PORTA_CATEGORIAS,
      ],
    },
  ],
})
export class ContasModule {}
