/** CartoesModule — CRUD de cartões, faturas e importação PDF/XLSX. */
import { Module } from "@nestjs/common";
import {
  CartoesCasos,
  PORTA_CARTOES,
  PORTA_CATEGORIAS,
  PORTA_CLOCK,
  PORTA_CONTAS,
  PORTA_EXTRATOR_FATURA,
} from "../application/index.js";
import type {
  CartaoRepositorio,
  CategoriaRepositorio,
  Clock,
  ContaRepositorio,
  ExtratorFatura,
} from "../application/index.js";
import { CartoesController } from "../adapters/http/controllers/cartoes.controller.js";
import { CoreModule } from "./core.module.js";

@Module({
  imports: [CoreModule],
  controllers: [CartoesController],
  providers: [
    {
      provide: CartoesCasos,
      useFactory: (
        cartoes: CartaoRepositorio,
        contas: ContaRepositorio,
        categorias: CategoriaRepositorio,
        extrator: ExtratorFatura,
        relogio: Clock,
      ) => new CartoesCasos(cartoes, contas, categorias, extrator, relogio),
      inject: [
        PORTA_CARTOES,
        PORTA_CONTAS,
        PORTA_CATEGORIAS,
        PORTA_EXTRATOR_FATURA,
        PORTA_CLOCK,
      ],
    },
  ],
})
export class CartoesModule {}
