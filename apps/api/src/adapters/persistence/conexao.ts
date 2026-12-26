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

/**
 * Descreve uma URL de banco sem expor segredo: mantém apenas protocolo,
 * usuário (quando presente), senha mascarada, host e caminho. Query string e
 * fragmento são descartados porque podem carregar credenciais.
 */
export function descreverUrlSegura(databaseUrl: string): string {
  if (databaseUrl === "") return "(ausente)";
  try {
    const parsed = new URL(databaseUrl);
    const credencial =
      parsed.username !== ""
        ? `${parsed.username}${parsed.password !== "" ? ":***" : ""}@`
        : parsed.password !== ""
          ? ":***@"
          : "";
    return `${parsed.protocol}//${credencial}${parsed.host}${parsed.pathname}`;
  } catch {
    return "(url inválida)";
  }
}

/** Substitui URLs/credenciais de banco em mensagens antes de logar ou propagar. */
export function mascararSegredosEmTexto(texto: string, databaseUrl = ""): string {
  let resultado = texto;
  if (databaseUrl !== "") {
    resultado = resultado
      .split(databaseUrl)
      .join(descreverUrlSegura(databaseUrl));
  }
  return resultado.replace(
    /(postgres(?:ql)?:\/\/[^@\s/]*):[^@\s]+@/gi,
    "$1:***@",
  );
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
        `DATABASE_URL inválido — esperado "postgres://..." ou "postgresql://..." (recebido: ${descreverUrlSegura(databaseUrl)})`,
      );
    }

    const pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });

    return new Conexao(pool, descreverUrlSegura(databaseUrl));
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
