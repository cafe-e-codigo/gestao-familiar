/**
 * CoreModule — composition root do armazenamento (SPEC-TECH II §3.2/§4):
 * liga implementação → porta em `useFactory` (R4/D5: binding mora aqui).
 * `DATABASE_URL` chega do env (12-factor III); o adaptador valida/fail-fast (D14).
 */
import { Module } from "@nestjs/common";
import {
  PORTA_AUTH_GATEWAY,
  PORTA_CATEGORIAS,
  PORTA_CLOCK,
  PORTA_CONTAS,
  PORTA_LANCAMENTOS,
  PORTA_SAUDACAO,
} from "../application";
import type { Clock } from "../application";
import { ClockDeSistema } from "../adapters/infra/clock";
import { AuthGatewaySqlite } from "../adapters/persistence/auth-gateway";
import { Conexao } from "../adapters/persistence/conexao";
import {
  CategoriaRepositorioSqlite,
  ContaRepositorioSqlite,
  LancamentoRepositorioSqlite,
  SaudacaoSqlite,
} from "../adapters/persistence/repositorios";

@Module({
  providers: [
    {
      provide: Conexao,
      useFactory: () => Conexao.abrir(process.env.DATABASE_URL ?? ""),
    },
    { provide: PORTA_CLOCK, useClass: ClockDeSistema },
    {
      provide: PORTA_AUTH_GATEWAY,
      useFactory: (conexao: Conexao, relogio: Clock) =>
        new AuthGatewaySqlite(conexao, relogio),
      inject: [Conexao, PORTA_CLOCK],
    },
    {
      provide: PORTA_LANCAMENTOS,
      useFactory: (conexao: Conexao) => new LancamentoRepositorioSqlite(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_CONTAS,
      useFactory: (conexao: Conexao) => new ContaRepositorioSqlite(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_CATEGORIAS,
      useFactory: (conexao: Conexao) => new CategoriaRepositorioSqlite(conexao),
      inject: [Conexao],
    },
    {
      provide: PORTA_SAUDACAO,
      useFactory: (conexao: Conexao) => new SaudacaoSqlite(conexao),
      inject: [Conexao],
    },
  ],
  exports: [
    Conexao,
    PORTA_CLOCK,
    PORTA_AUTH_GATEWAY,
    PORTA_LANCAMENTOS,
    PORTA_CONTAS,
    PORTA_CATEGORIAS,
    PORTA_SAUDACAO,
  ],
})
export class CoreModule {}
