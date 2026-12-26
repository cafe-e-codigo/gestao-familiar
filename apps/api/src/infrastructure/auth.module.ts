/** AuthModule (SPEC-TECH II §4): AuthCasos + AuthController + ConfigHttp do cookie. */
import { Module } from "@nestjs/common";
import { PORTA_AUTH_GATEWAY, PORTA_CLOCK, AuthCasos } from "../application/index.js";
import type { AuthGateway, Clock } from "../application/index.js";
import { ConfigHttp } from "../adapters/http/config.js";
import { AuthController } from "../adapters/http/controllers/auth.controller.js";
import { CoreModule } from "./core.module.js";

@Module({
  imports: [CoreModule],
  controllers: [AuthController],
  providers: [
    {
      provide: ConfigHttp,
      // 12-factor III: só env; default documentado no `.env.example`.
      useFactory: () => new ConfigHttp(process.env.COOKIE_SECURE === "true"),
    },
    {
      provide: AuthCasos,
      useFactory: (gateway: AuthGateway, relogio: Clock) =>
        new AuthCasos(gateway, relogio),
      inject: [PORTA_AUTH_GATEWAY, PORTA_CLOCK],
    },
  ],
  // Exportado: o APP_GUARD (SessaoGuard) é provido no AppModule.
  exports: [AuthCasos],
})
export class AuthModule {}
