/**
 * OpenapiModule — serve o contrato gerado (`GET /api.yaml`) e o Swagger UI
 * local (`GET /api/docs`) — SPEC-TECH II (linha 521). Sem portas: adaptador de
 * infra puro lendo artefato de build, como o HealthModule.
 */
import { Module } from "@nestjs/common";
import { DocsController, OpenapiController } from "../adapters/infra/openapi.controller.js";

@Module({
  controllers: [OpenapiController, DocsController],
})
export class OpenapiModule {}
