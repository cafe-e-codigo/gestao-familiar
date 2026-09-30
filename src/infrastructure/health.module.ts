/** HealthModule (SPEC-TECH II §4): healthz fora do prefixo `/api` e fora de domínio. */
import { Module } from "@nestjs/common";
import { HealthController } from "../adapters/infra/health.controller";
import { CoreModule } from "./core.module";

@Module({
  imports: [CoreModule],
  controllers: [HealthController],
})
export class HealthModule {}
