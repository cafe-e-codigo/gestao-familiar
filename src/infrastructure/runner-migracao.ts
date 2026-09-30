/**
 * Runner de migração — SPEC-TECH III §5.1 (script TS próprio ~60 linhas; sem
 * Knex/Prisma; D10). Ciclo por execução:
 *
 *   1. SELECT dos pendentes + conferência de checksum dos já aplicados (≠ disco ⇒ aborta, P2)
 *   2. PRAGMA integrity_check → ≠ "ok" ⇒ ABORTA antes do DDL, zero snapshots (P3)
 *   3. VACUUM INTO $BACKUP_DIR/<db>-NNNN-<timestamp>.db (alvo não pode existir) + prune 5 (P4)
 *   4. BEGIN → executa o SQL → INSERT schema_migrations → COMMIT; erro ⇒ ROLLBACK + exit ≠ 0
 *
 * LOCAL (desvio anotado no relatório T3): mora em `src/infrastructure/` e não em
 * `src/adapters/infra/` como pediu Tupã — R3 proíbe adapters/infra importar a
 * `Conexao` de adapters/persistence; a composition root importa os dois lados.
 * Hook de dialeto §7.1: scheme do DATABASE_URL escolhe `migrations/<dialeto>/`.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { basename, join } from "node:path";
import { Conexao } from "../adapters/persistence/conexao";

/** Retenção de snapshots (§5.1/M3): mantém os 5 mais recentes. */
export const RETENCAO_SNAPSHOTS = 5;

export interface ResultadoMigracao {
  aplicadas: string[];
  pendentes: string[];
  snapshots: string[];
}

interface ArquivoMigracao {
  versao: string;
  nome: string;
  sql: string;
}

const sha256 = (texto: string): string =>
  createHash("sha256").update(texto).digest("hex");

/** `file:` → sqlite; `postgres:` → postgres (§7.1; P0 só sqlite). */
function dialetoDe(databaseUrl: string): string {
  if (databaseUrl.startsWith("file:")) return "sqlite";
  if (databaseUrl.startsWith("postgres:")) return "postgres";
  throw new Error(
    `DATABASE_URL sem scheme reconhecido (file:/postgres:): ${databaseUrl}`,
  );
}

/** `NNNN_descricao.sql` em ordem lexical; `NNNN_down.sql` nunca é pendente. */
function listarMigracoes(diretorio: string): ArquivoMigracao[] {
  if (!existsSync(diretorio)) {
    throw new Error(`Diretório de migrações inexistente: ${diretorio}`);
  }
  return readdirSync(diretorio)
    .filter((nome) => /^\d{4}_.+\.sql$/.test(nome) && !nome.endsWith("_down.sql"))
    .sort()
    .map((nome) => ({
      versao: nome.slice(0, 4),
      nome,
      sql: readFileSync(join(diretorio, nome), "utf8"),
    }));
}

/** Literal SQL seguro para `VACUUM INTO '<path>'` (aspas duplicadas). */
const literal = (caminho: string): string => `'${caminho.replace(/'/g, "''")}'`;

/** Mantém os `RETENCAO_SNAPSHOTS` mais recentes por mtime; loga o que apaga. */
function podarSnapshots(
  backupDir: string,
  prefixo: string,
  log: (linha: string) => void,
): void {
  const snapshots = readdirSync(backupDir)
    .filter((nome) => nome.startsWith(prefixo) && nome.endsWith(".db"))
    .map((nome) => join(backupDir, nome))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);

  for (const excedente of snapshots.slice(RETENCAO_SNAPSHOTS)) {
    unlinkSync(excedente);
    log(`db:migrate — prune: removido ${basename(excedente)} (retenção ${RETENCAO_SNAPSHOTS})`);
  }
}

export function executarMigracao(opcoes: {
  databaseUrl: string;
  /** Raiz do repo (de onde `pnpm db:migrate` roda). */
  raizRepo: string;
  backupDir: string;
  log?: (linha: string) => void;
}): ResultadoMigracao {
  const log = opcoes.log ?? console.log;
  const dialeto = dialetoDe(opcoes.databaseUrl);
  const diretorio = join(opcoes.raizRepo, "migrations", dialeto);
  const conexao = Conexao.abrir(opcoes.databaseUrl);
  const db = conexao.db;

  try {
    // Registro do próprio runner (D10) — DDL fora do runner é proibido (§8).
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      aplicado_em TEXT NOT NULL
    )`);

    // 1. pendentes + conferência de checksum dos já aplicados
    const arquivos = listarMigracoes(diretorio);
    const aplicadas = db
      .prepare("SELECT version, checksum FROM schema_migrations ORDER BY version")
      .all() as { version: string; checksum: string }[];
    const porVersao = new Map(arquivos.map((a) => [a.versao, a]));

    for (const linha of aplicadas) {
      const arquivo = porVersao.get(linha.version);
      if (arquivo === undefined) {
        throw new Error(
          `Migração aplicada ${linha.version} não existe em ${diretorio} — aborta`,
        );
      }
      if (sha256(arquivo.sql) !== linha.checksum) {
        throw new Error(
          `Checksum divergente para ${linha.version} (arquivo editado pós-aplicação) — aborta (P2)`,
        );
      }
    }

    const jaAplicadas = new Set(aplicadas.map((l) => l.version));
    const pendentes = arquivos.filter((a) => !jaAplicadas.has(a.versao));
    const resultado: ResultadoMigracao = {
      aplicadas: [],
      pendentes: pendentes.map((p) => p.nome),
      snapshots: [],
    };

    if (pendentes.length === 0) {
      log("db:migrate — nenhuma migração pendente");
      return resultado;
    }

    // 2. integridade antes de qualquer DDL/snapshot
    const integridade = db.pragma("integrity_check", { simple: true });
    if (integridade !== "ok") {
      throw new Error(
        `integrity_check devolveu "${String(integridade)}" — aborta antes do DDL, zero snapshots (P3)`,
      );
    }

    mkdirSync(opcoes.backupDir, { recursive: true });

    for (const migracao of pendentes) {
      // 3. snapshot ANTES da migração (§5.1/M1 — antes de TODA migração)
      const prefixo = `${basename(opcoes.databaseUrl.replace(/^file:/, ""), ".db")}-${migracao.versao}-`;
      const destino = join(
        opcoes.backupDir,
        `${prefixo}${Date.now()}.db`,
      );
      db.exec(`VACUUM INTO ${literal(destino)}`);
      resultado.snapshots.push(destino);
      log(`db:migrate — snapshot: ${destino}`);
      podarSnapshots(opcoes.backupDir, `${basename(opcoes.databaseUrl.replace(/^file:/, ""), ".db")}-`, log);

      // 4. BEGIN → SQL → INSERT → COMMIT; erro ⇒ ROLLBACK + exit ≠ 0
      db.exec("BEGIN");
      try {
        db.exec(migracao.sql);
        db.prepare(
          "INSERT INTO schema_migrations (version, checksum, aplicado_em) VALUES (?, ?, ?)",
        ).run(migracao.versao, sha256(migracao.sql), new Date().toISOString());
        db.exec("COMMIT");
      } catch (erro) {
        db.exec("ROLLBACK");
        throw new Error(
          `Falha ao aplicar ${migracao.nome}: ${erro instanceof Error ? erro.message : String(erro)}`,
        );
      }
      resultado.aplicadas.push(migracao.nome);
      log(`db:migrate — aplicada ${migracao.nome}`);
    }

    return resultado;
  } finally {
    conexao.fechar();
  }
}
