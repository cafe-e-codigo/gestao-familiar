/**
 * Helper de isolamento para testes contra PostgreSQL 17 real:
 * cada suite cria um schema exclusivo (`test_<prefixo>_<random>`) e o remove
 * no `afterAll`, sem tocar no schema `public`.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Conexao } from "../../src/adapters/persistence/conexao.js";

export interface SchemaTeste {
  schema: string;
  databaseUrl: string;
  limpar: () => Promise<void>;
}

export async function criarSchemaTeste(prefixo: string): Promise<SchemaTeste> {
  // Prioriza TEST_DATABASE_URL para nunca apontar por engano ao banco de dados real
  // carregado por `apps/api/.env` (DATABASE_URL). O banco de teste precisa conter
  // "test" no nome (ex.: orcamento_familiar_test); os schemas `test_*` são criados
  // e removidos somente nele, sem tocar no schema `public`.
  const baseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!baseUrl) {
    throw new Error(
      "TEST_DATABASE_URL (ou DATABASE_URL) ausente para testes PostgreSQL",
    );
  }
  const nomeBanco = new URL(baseUrl).pathname.replace(/^\//, "");
  if (!/test/i.test(nomeBanco)) {
    throw new Error(
      `Recusando rodar testes contra banco "${nomeBanco}": use um banco separado com "test" no nome via TEST_DATABASE_URL`,
    );
  }

  const sufixo = randomUUID().replace(/-/g, "").slice(0, 12);
  const limpo = prefixo.toLowerCase().replace(/[^a-z0-9_]/g, "");
  const schema = `test_${limpo}_${sufixo}`;

  const admin = Conexao.abrir(baseUrl);
  try {
    await admin.query(`CREATE SCHEMA "${schema}"`);
  } finally {
    await admin.fechar();
  }

  const url = new URL(baseUrl);
  url.searchParams.set("options", `-c search_path=${schema}`);

  return {
    schema,
    databaseUrl: url.toString(),
    limpar: async () => {
      const conn = Conexao.abrir(baseUrl);
      try {
        await conn.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      } finally {
        await conn.fechar();
      }
    },
  };
}
