/** CategoriasModule (SPEC-TECH II §4). */
import { Module } from "@nestjs/common";
import { PORTA_CATEGORIAS, PORTA_CLOCK, CategoriasCasos } from "../application/index.js";
import type { CategoriaRepositorio, Clock } from "../application/index.js";
import { CategoriasController } from "../adapters/http/controllers/categorias.controller.js";
import { CoreModule } from "./core.module.js";

@Module({
  imports: [CoreModule],
  controllers: [CategoriasController],
  providers: [
    {
      provide: CategoriasCasos,
      useFactory: (repositorio: CategoriaRepositorio, relogio: Clock) =>
        new CategoriasCasos(repositorio, relogio),
      inject: [PORTA_CATEGORIAS, PORTA_CLOCK],
    },
  ],
})
export class CategoriasModule {}
