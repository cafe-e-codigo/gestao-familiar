/**
 * Boot da API (SPEC-TECH II §3.2: `main` da composition root).
 * - `.env` via dotenv (§10-1: consumido igual por dev/compose).
 * - Prefixo global `/api` com `healthz`, `api.yaml` e `api/docs` fora (§8).
 * - Falha de boot (D14/P7/P8: DATABASE_URL relativo, assert de FK) aborta AQUI,
 *   com exit ≠ 0, ANTES de aceitar request.
 */
import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function iniciar(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix("api", {
    exclude: [
      "healthz",
      "healthz/{*path}",
      "api.yaml",
      "api/docs",
      "api/docs/{*path}",
    ],
  });
  app.enableShutdownHooks(); // SIGTERM → graceful (12-factor III)

  const porta = Number(process.env.PORT ?? "3000");
  if (!Number.isInteger(porta) || porta <= 0) {
    throw new Error(`PORT inválida no env: ${process.env.PORT}`);
  }
  const host = process.env.HOST ?? "127.0.0.1";

  await app.listen(porta, host);
  console.log(`[boot] API escutando em http://${host}:${porta}`);
}

iniciar().catch((erro: unknown) => {
  console.error("[boot] falha ao iniciar — processo aborta (fail-fast):", erro);
  process.exit(1);
});
