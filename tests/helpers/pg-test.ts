/**
 * Helper de isolamento para testes contra PostgreSQL 17 real:
 * cada suite cria um schema exclusivo (`test_<prefixo>_<random>`) e o remove
 * no `afterAll`, sem tocar no schema `public`.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Conexao } from "../../src/adapters/persistence/conexao";

export interface SchemaTeste {
  schema: string;
  databaseUrl: string;
  limpar: () => Promise<void>;
}

export async function criarSchemaTeste(prefixo: string): Promise<SchemaTeste> {
  const baseUrl = process.env.DATABASE_URL;
  if (!baseUrl) {
    throw new Error("DATABASE_URL ausente para testes PostgreSQL");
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
