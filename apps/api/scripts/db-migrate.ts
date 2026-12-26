/**
 * `pnpm db:migrate` — wrapper do runner de migração PostgreSQL.
 * Exit 0 = pendentes aplicadas (ou nenhuma); exit ≠ 0 = aborto (ROLLBACK feito).
 */
import "dotenv/config";
import { mascararSegredosEmTexto } from "../src/adapters/persistence/conexao.js";
import { executarMigracao } from "../src/infrastructure/runner-migracao.js";

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl === "") {
    throw new Error("DATABASE_URL ausente no env (veja .env.example)");
  }
  await executarMigracao({ databaseUrl });
}

main()
  .then(() => process.exit(0))
  .catch((erro: unknown) => {
    const detalhe = mascararSegredosEmTexto(
      erro instanceof Error ? erro.message : String(erro),
      process.env.DATABASE_URL ?? "",
    );
    console.error(`db:migrate — FALHA (exit ≠ 0): ${detalhe}`);
    process.exit(1);
  });
