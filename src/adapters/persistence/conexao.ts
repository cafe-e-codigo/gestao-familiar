/**
 * Connection factory PostgreSQL — Pool `pg` com validação fail-fast de
 * `DATABASE_URL` no boot, helper transacional e encerramento gracioso.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { Pool } from "pg";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";

/** Falha de boot — processo aborta ANTES de aceitar request. */
export class FalhaDeBoot extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "FalhaDeBoot";
  }
}

function mascararUrl(databaseUrl: string): string {
  try {
    const parsed = new URL(databaseUrl);
    if (parsed.password) parsed.password = "***";
    return parsed.toString();
  } catch {
    return "(url inválida)";
  }
}

export class Conexao {
  private readonly txContext = new AsyncLocalStorage<PoolClient>();

  private constructor(
    readonly pool: Pool,
    readonly descricaoSegura: string,
  ) {}

  static abrir(databaseUrl: string): Conexao {
    if (!databaseUrl.startsWith("postgres://") && !databaseUrl.startsWith("postgresql://")) {
      throw new FalhaDeBoot(
        `DATABASE_URL inválido — esperado "postgres://..." ou "postgresql://...": ${databaseUrl}`,
      );
    }

    const pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });

    return new Conexao(pool, mascararUrl(databaseUrl));
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> {
    const clientAtivo = this.txContext.getStore();
    if (clientAtivo) {
      return clientAtivo.query<T>(sql, params);
    }
    return this.pool.query<T>(sql, params);
  }

  async transacao<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const clientAtivo = this.txContext.getStore();
    if (clientAtivo) {
      return fn(clientAtivo);
    }
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const resultado = await this.txContext.run(client, () => fn(client));
      await client.query("COMMIT");
      return resultado;
    } catch (erro) {
      await client.query("ROLLBACK");
      throw erro;
    } finally {
      client.release();
    }
  }

  async verificarConectividade(): Promise<void> {
    await this.pool.query("SELECT 1");
  }

  async fechar(): Promise<void> {
    await this.pool.end();
  }
}
