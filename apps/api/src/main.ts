/**
 * Boot da API (composition root).
 * - `.env` via dotenv.
 * - Executa migrations pendentes de forma não-destrutiva antes de aceitar tráfego.
 * - Habilita shutdown hooks para encerrar o pool PostgreSQL em SIGINT/SIGTERM.
 */
import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { mascararSegredosEmTexto } from "./adapters/persistence/conexao.js";
import { configurarApp } from "./infrastructure/app.config.js";
import { AppModule } from "./infrastructure/app.module.js";
import { executarMigracao } from "./infrastructure/runner-migracao.js";

async function iniciar(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  await executarMigracao({ databaseUrl });
  console.log("[boot] PostgreSQL conectado e migrations em dia");

  const app = await NestFactory.create(AppModule);
  configurarApp(app);
  app.enableShutdownHooks();

  const porta = Number(process.env.PORT ?? "3000");
  if (!Number.isInteger(porta) || porta <= 0) {
    throw new Error(`PORT inválida no env: ${process.env.PORT}`);
  }
  const host = process.env.HOST ?? "127.0.0.1";

  await app.listen(porta, host);
  console.log(`[boot] API escutando em http://${host}:${porta}`);
}

iniciar().catch((erro: unknown) => {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  const detalhe =
    erro instanceof Error
      ? `${erro.name}: ${mascararSegredosEmTexto(erro.message, databaseUrl)}`
      : mascararSegredosEmTexto(String(erro), databaseUrl);
  console.error(`[boot] falha ao iniciar — processo aborta (fail-fast): ${detalhe}`);
  process.exit(1);
});
