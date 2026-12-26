/**
 * Configuração compartilhada da aplicação NestJS (prefixo global, segurança HTTP,
 * rate limiting e shutdown hooks) — usada por `main.ts` e pelos testes HTTP.
 */
import type { INestApplication } from "@nestjs/common";
import type { Express } from "express";
import { criarLimitadorAuth, headersSeguranca } from "../adapters/http/seguranca.js";

export function configurarApp(
  app: INestApplication,
  opcoes: { maxTentativasAuth?: number } = {},
): void {
  const expressApp = app.getHttpAdapter().getInstance() as Express;
  expressApp.set("trust proxy", 1);
  expressApp.disable("x-powered-by");
  expressApp.use(headersSeguranca);

  const limiteAuth =
    opcoes.maxTentativasAuth ??
    (Number(process.env.AUTH_RATE_LIMIT_MAX) || 15);
  expressApp.use(criarLimitadorAuth(limiteAuth));

  app.setGlobalPrefix("api", {
    exclude: [
      "healthz",
      "healthz/{*path}",
      "api.yaml",
      "api/docs",
      "api/docs/{*path}",
    ],
  });
  app.enableShutdownHooks();
}
