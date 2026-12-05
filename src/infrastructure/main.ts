/**
 * Boot da API (composition root).
 * - `.env` via dotenv.
 * - Executa migrations pendentes de forma não-destrutiva antes de aceitar tráfego.
 * - Habilita shutdown hooks para encerrar o pool PostgreSQL em SIGINT/SIGTERM.
 */
import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { configurarApp } from "./app.config";
import { AppModule } from "./app.module";
import { executarMigracao } from "./runner-migracao";

async function iniciar(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  await executarMigracao({
    databaseUrl,
    raizRepo: process.cwd(),
  });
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
  console.error("[boot] falha ao iniciar — processo aborta (fail-fast):", erro);
  process.exit(1);
});
