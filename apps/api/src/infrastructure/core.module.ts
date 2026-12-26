/**
 * CoreModule — composition root do armazenamento:
 * liga implementação PostgreSQL → porta em `useFactory`.
 */
import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module.js";
import {
  PORTA_AUTH_GATEWAY,
  PORTA_CARTOES,
  PORTA_CATEGORIAS,
  PORTA_CLOCK,
  PORTA_CONTAS,
  PORTA_EXPORTADOR_EXTRATO,
  PORTA_EXTRATOR_EXTRATO,
  PORTA_EXTRATOR_FATURA,
  PORTA_LANCAMENTOS,
  PORTA_SAUDACAO,
} from "../application/index.js";
import type { Clock } from "../application/index.js";
import { ClockDeSistema } from "../adapters/infra/clock.js";
import { ExportadorExtratoAdapter } from "../adapters/infra/exportador-extrato.js";
import { ExtratorExtratoAdapter } from "../adapters/infra/extrator-extrato.js";
import { ExtratorFaturaAdapter } from "../adapters/infra/extrator-fatura.js";
import { AuthGatewayPostgres } from "../adapters/persistence/auth-gateway.js";
import { Conexao } from "../adapters/persistence/conexao.js";
import {
  CartaoRepositorioPostgres,
  CategoriaRepositorioPostgres,
  ContaRepositorioPostgres,
  LancamentoRepositorioPostgres,
  SaudacaoPostgres,
} from "../adapters/persistence/repositorios.js";

@Module({
  imports: [DatabaseModule],
  providers: [
    { provide: PORTA_CLOCK, useClass: ClockDeSistema },
    {
      provide: PORTA_AUTH_GATEWAY,
      useFactory: (conexao: Conexao, relogio: Clock) =>
        new AuthGatewayPostgres(conexao, relogio),
      inject: [Conexao, PORTA_CLOCK],
    },
    {
      provide: PORTA_LANCAMENTOS,
      useFactory: (conexao: Conexao) => new LancamentoRepositorioPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_CONTAS,
      useFactory: (conexao: Conexao) => new ContaRepositorioPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_CATEGORIAS,
      useFactory: (conexao: Conexao) => new CategoriaRepositorioPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_SAUDACAO,
      useFactory: (conexao: Conexao) => new SaudacaoPostgres(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_CARTOES,
      useFactory: (conexao: Conexao) => new CartaoRepositorioPostgres(conexao),
      inject: [Conexao],
    },
    { provide: PORTA_EXTRATOR_FATURA, useClass: ExtratorFaturaAdapter },
    { provide: PORTA_EXPORTADOR_EXTRATO, useClass: ExportadorExtratoAdapter },
    { provide: PORTA_EXTRATOR_EXTRATO, useClass: ExtratorExtratoAdapter },
  ],
  exports: [
    // Reexporta DatabaseModule (e, com ele, `Conexao`) aos módulos consumidores.
    DatabaseModule,
    PORTA_CLOCK,
    PORTA_AUTH_GATEWAY,
    PORTA_LANCAMENTOS,
    PORTA_CONTAS,
    PORTA_CATEGORIAS,
    PORTA_SAUDACAO,
    PORTA_CARTOES,
    PORTA_EXTRATOR_FATURA,
    PORTA_EXPORTADOR_EXTRATO,
    PORTA_EXTRATOR_EXTRATO,
  ],
})
export class CoreModule {}
