/**
 * `pnpm db:migrate` — wrapper do runner (SPEC-TECH III §5.1/§9 P1).
 * Exit 0 = pendentes aplicadas (ou nenhuma); exit ≠ 0 = aborto (checksum,
 * integridade ou DDL falhou — ROLLBACK já feito pelo runner).
 */
import "dotenv/config";
import { executarMigracao } from "../src/infrastructure/runner-migracao";

try {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl === "") {
    throw new Error("DATABASE_URL ausente no env (veja .env.example)");
  }
  executarMigracao({
    databaseUrl,
    raizRepo: process.cwd(),
    backupDir: process.env.BACKUP_DIR ?? `${process.cwd()}/backups`,
  });
  process.exit(0);
} catch (erro) {
  console.error(
    `db:migrate — FALHA (exit ≠ 0): ${erro instanceof Error ? erro.message : String(erro)}`,
  );
  process.exit(1);
}
