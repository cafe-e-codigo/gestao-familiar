/**
 * Connection factory — SPEC-TECH III §6 (PRAGMAs no primeiro bloco de cada
 * conexão + assert de boot fail-fast + `DATABASE_URL` absoluto, D14/P8).
 * PRAGMA fora daqui é proibido (ban list III §8).
 */
import Database from "better-sqlite3";

/** Falha de boot — processo aborta ANTES de aceitar request (P7/P8). */
export class FalhaDeBoot extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "FalhaDeBoot";
  }
}

export class Conexao {
  private constructor(readonly db: Database.Database) {}

  static abrir(databaseUrl: string): Conexao {
    if (!databaseUrl.startsWith("file:")) {
      throw new FalhaDeBoot(
        `DATABASE_URL inválido — esperado "file:/caminho/absoluto" (D14): ${databaseUrl}`,
      );
    }
    const caminho = databaseUrl.slice("file:".length);
    if (!caminho.startsWith("/")) {
      throw new FalhaDeBoot(
        `DATABASE_URL relativo recusado no boot (veredito Thor A4) — use file:/absoluto: ${databaseUrl}`,
      );
    }

    const db = new Database(caminho);
    try {
      db.pragma("foreign_keys = ON"); // SQLite nasce com FK desligada (§6)
      db.pragma("journal_mode = WAL");
      db.pragma("busy_timeout = 5000");
      db.pragma("synchronous = NORMAL");

      const foreignKeys = db.pragma("foreign_keys", { simple: true });
      if (foreignKeys !== 1) {
        throw new FalhaDeBoot(
          `PRAGMA foreign_keys devolveu ${String(foreignKeys)} (esperado 1) — aborta o start (§6)`,
        );
      }
    } catch (erro) {
      db.close();
      throw erro;
    }
    return new Conexao(db);
  }

  fechar(): void {
    this.db.close();
  }
}
