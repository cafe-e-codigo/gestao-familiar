/** HealthModule (SPEC-TECH II §4): healthz fora do prefixo `/api` e fora de domínio. */
import { Module } from "@nestjs/common";
import { HealthController } from "../adapters/infra/health.controller.js";
import { CoreModule } from "./core.module.js";

@Module({
  imports: [CoreModule],
  controllers: [HealthController],
})
export class HealthModule {}
