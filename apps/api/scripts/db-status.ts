/**
 * `pnpm db:status` — diagnóstico somente-leitura do PostgreSQL:
 * versão, migrations aplicadas e contagem de registros por tabela.
 */
import "dotenv/config";
import {
  Conexao,
  mascararSegredosEmTexto,
} from "../src/adapters/persistence/conexao.js";

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl === "") {
    throw new Error("DATABASE_URL ausente no env (veja .env.example)");
  }

  const conexao = Conexao.abrir(databaseUrl);
  try {
    const ver = await conexao.query<{ version: string }>("SELECT version()");
    console.log(`[db:status] Conectado: ${conexao.descricaoSegura}`);
    console.log(`[db:status] Engine: ${ver.rows[0]?.version ?? "desconhecida"}`);

    const migs = await conexao.query<{ version: string; nome: string; aplicado_em: string }>(
      "SELECT version, nome, aplicado_em FROM schema_migrations ORDER BY version",
    );
    console.log(`[db:status] Migrations aplicadas (${migs.rows.length}):`);
    for (const m of migs.rows) {
      console.log(`  - ${m.version} (${m.nome}) em ${m.aplicado_em}`);
    }

    const tabelas = ["usuario", "conta", "categoria", "cartao", "lancamento"] as const;
    console.log("[db:status] Contagens:");
    for (const tabela of tabelas) {
      const res = await conexao.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM ${tabela}`,
      );
      console.log(`  - ${tabela}: ${res.rows[0]?.total ?? "0"}`);
    }
  } finally {
    await conexao.fechar();
  }
}

main()
  .then(() => process.exit(0))
  .catch((erro: unknown) => {
    const detalhe = mascararSegredosEmTexto(
      erro instanceof Error ? erro.message : String(erro),
      process.env.DATABASE_URL ?? "",
    );
    console.error(`db:status — FALHA: ${detalhe}`);
    process.exit(1);
  });
