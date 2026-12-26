/**
 * AppModule — composition root (SPEC-TECH I §3.3: importa os dois lados; R7 é
 * só sobre os lados). Guard global (§9: autentica e injeta `ator`) + exception
 * filter RFC 9457 global (§7).
 */
import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { SessaoGuard } from "../adapters/auth/sessao.guard.js";
import { FiltroDeExcecoes } from "../adapters/http/exception-filter.js";
import { AssistenteModule } from "./assistente.module.js";
import { AuthModule } from "./auth.module.js";
import { CartoesModule } from "./cartoes.module.js";
import { CategoriasModule } from "./categorias.module.js";
import { ContasModule } from "./contas.module.js";
import { CoreModule } from "./core.module.js";
import { HealthModule } from "./health.module.js";
import { InvestimentosModule } from "./investimentos.module.js";
import { LancamentosModule } from "./lancamentos.module.js";
import { OpenapiModule } from "./openapi.module.js";
import { RelatoriosModule } from "./relatorios.module.js";

@Module({
  imports: [
    CoreModule,
    AuthModule,
    AssistenteModule,
    CartoesModule,
    CategoriasModule,
    ContasModule,
    InvestimentosModule,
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
