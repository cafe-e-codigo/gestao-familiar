/**
 * InvestimentosModule — composition root da Carteira de Investimentos e Risco Quantitativo.
 * Liga repositórios PostgreSQL e provedor de mercado às portas do application via useFactory.
 */
import { Module } from "@nestjs/common";
import {
  InvestimentosCasos,
  PORTA_CARTEIRA,
  PORTA_CLOCK,
  PORTA_PROVEDOR_MERCADO,
  PORTA_SERIES_MERCADO,
} from "../application/index.js";
import type {
  CarteiraRepositorio,
  Clock,
  ProvedorDadosMercado,
  SerieMercadoRepositorio,
} from "../application/index.js";
import { InvestimentosController } from "../adapters/http/controllers/investimentos.controller.js";
import { ProvedorMercadoCompostoAdapter } from "../adapters/http/mercado/provedor-mercado-composto.adapter.js";
import { Conexao } from "../adapters/persistence/conexao.js";
import {
  CarteiraRepositorioPostgres,
  SerieMercadoRepositorioPostgres,
} from "../adapters/persistence/investimentos-repositorio.js";
import { CoreModule } from "./core.module.js";

@Module({
  imports: [CoreModule],
  controllers: [InvestimentosController],
  providers: [
    {
      provide: PORTA_CARTEIRA,
      useFactory: (conexao: Conexao) => new CarteiraRepositorioPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_SERIES_MERCADO,
      useFactory: (conexao: Conexao) => new SerieMercadoRepositorioPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_PROVEDOR_MERCADO,
      useFactory: () => new ProvedorMercadoCompostoAdapter(),
    },
    {
      provide: InvestimentosCasos,
      useFactory: (
        carteira: CarteiraRepositorio,
        series: SerieMercadoRepositorio,
        provedor: ProvedorDadosMercado,
        relogio: Clock,
      ) => new InvestimentosCasos(carteira, series, provedor, relogio),
      inject: [
        PORTA_CARTEIRA,
        PORTA_SERIES_MERCADO,
        PORTA_PROVEDOR_MERCADO,
        PORTA_CLOCK,
      ],
    },
  ],
  exports: [
    PORTA_CARTEIRA,
    PORTA_SERIES_MERCADO,
    PORTA_PROVEDOR_MERCADO,
    InvestimentosCasos,
  ],
})
export class InvestimentosModule {}
