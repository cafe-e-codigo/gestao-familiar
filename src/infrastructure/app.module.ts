/**
 * AppModule — composition root (SPEC-TECH I §3.3: importa os dois lados; R7 é
 * só sobre os lados). Guard global (§9: autentica e injeta `ator`) + exception
 * filter RFC 9457 global (§7).
 */
import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { SessaoGuard } from "../adapters/auth/sessao.guard";
import { FiltroDeExcecoes } from "../adapters/http/exception-filter";
import { AssistenteModule } from "./assistente.module";
import { AuthModule } from "./auth.module";
import { CartoesModule } from "./cartoes.module";
import { CategoriasModule } from "./categorias.module";
import { ContasModule } from "./contas.module";
import { CoreModule } from "./core.module";
import { HealthModule } from "./health.module";
import { LancamentosModule } from "./lancamentos.module";
import { OpenapiModule } from "./openapi.module";
import { RelatoriosModule } from "./relatorios.module";

@Module({
  imports: [
    CoreModule,
    AuthModule,
    AssistenteModule,
    CartoesModule,
    CategoriasModule,
    ContasModule,
    LancamentosModule,
    RelatoriosModule,
    HealthModule,
    OpenapiModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: SessaoGuard },
    { provide: APP_FILTER, useClass: FiltroDeExcecoes },
  ],
})
export class AppModule {}
