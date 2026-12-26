/**
 * Runner de migração PostgreSQL — idempotente, não-destrutivo e serializado por
 * `pg_advisory_lock`. Ciclo por execução:
 *
 *   1. Garante `schema_migrations` (`version`, `nome`, `checksum`, `aplicado_em`)
 *   2. Confere checksum de todas as migrações já aplicadas (≠ disco ⇒ aborta)
 *   3. Para cada pendente em ordem lexical (`NNNN_descricao.sql`):
 *      BEGIN → executa SQL → INSERT schema_migrations → COMMIT (erro ⇒ ROLLBACK)
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Conexao,
  descreverUrlSegura,
  mascararSegredosEmTexto,
} from "../adapters/persistence/conexao.js";

const MIGRATION_LOCK_KEY = 73918273;

export interface ResultadoMigracao {
  aplicadas: string[];
  pendentes: string[];
}

interface ArquivoMigracao {
  versao: string;
  nome: string;
  sql: string;
}

const sha256 = (texto: string): string =>
  createHash("sha256").update(texto).digest("hex");

function dialetoDe(databaseUrl: string): string {
  if (databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://")) {
    return "postgres";
  }
  throw new Error(
    `DATABASE_URL sem scheme reconhecido (esperado postgres:// ou postgresql://; recebido: ${descreverUrlSegura(databaseUrl)})`,
  );
}

/**
 * Resolve o diretório de migrações sem depender do `cwd`:
 * 1. override explícito (`opcoes.migrationsDir` ou `MIGRATIONS_DIR`);
 * 2. `raizRepo` explícito, quando o chamador fornece uma raiz (testes/fixtures);
 * 3. caminho relativo ao módulo/pacote (`import.meta.dirname` subindo a árvore),
 *    funcionando de `apps/api`, da raiz do monorepo e do container Docker.
 */
export function resolverDiretorioMigracoes(
  dialeto: string,
  opcoes: { migrationsDir?: string; raizRepo?: string } = {},
): string {
  const candidatos: string[] = [];
  for (const dirigido of [opcoes.migrationsDir, process.env.MIGRATIONS_DIR]) {
    if (dirigido !== undefined && dirigido !== "") {
      candidatos.push(join(dirigido, dialeto), resolve(dirigido));
    }
  }

  if (opcoes.raizRepo !== undefined && opcoes.raizRepo !== "") {
    candidatos.push(join(opcoes.raizRepo, "migrations", dialeto));
    candidatos.push(join(opcoes.raizRepo, "apps", "api", "migrations", dialeto));
  }

  const dirModulo = import.meta.dirname ?? dirname(fileURLToPath(import.meta.url));
  let atual = resolve(dirModulo);
  for (let nivel = 0; nivel < 8; nivel += 1) {
    candidatos.push(join(atual, "migrations", dialeto));
    const acima = dirname(atual);
    if (acima === atual) break;
    atual = acima;
  }

  for (const candidato of candidatos) {
    if (existsSync(candidato)) return candidato;
  }
  throw new Error(
    `Diretório de migrações inexistente para o dialeto "${dialeto}"; caminhos verificados: ${candidatos.join(", ") || "(nenhum)"}`,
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

export async function executarMigracao(opcoes: {
  databaseUrl: string;
  raizRepo?: string;
  migrationsDir?: string;
  log?: (linha: string) => void;
}): Promise<ResultadoMigracao> {
  const log = opcoes.log ?? console.log;
  const dialeto = dialetoDe(opcoes.databaseUrl);
  const diretorio = resolverDiretorioMigracoes(dialeto, {
    migrationsDir: opcoes.migrationsDir,
    raizRepo: opcoes.raizRepo,
  });
  const conexao = Conexao.abrir(opcoes.databaseUrl);
  const client = await conexao.pool.connect();

  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);

    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      checksum TEXT NOT NULL,
      aplicado_em TEXT NOT NULL
    )`);

    const arquivos = listarMigracoes(diretorio);
    const { rows: aplicadas } = await client.query<{
      version: string;
      nome: string;
      checksum: string;
    }>("SELECT version, nome, checksum FROM schema_migrations ORDER BY version");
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
          `Checksum divergente para ${linha.version} (arquivo editado pós-aplicação) — aborta`,
        );
      }
      if (linha.nome === "") {
        await client.query("UPDATE schema_migrations SET nome = $1 WHERE version = $2", [
          arquivo.nome,
          linha.version,
        ]);
      }
    }

    const jaAplicadas = new Set(aplicadas.map((l) => l.version));
    const pendentes = arquivos.filter((a) => !jaAplicadas.has(a.versao));
    const resultado: ResultadoMigracao = {
      aplicadas: [],
      pendentes: pendentes.map((p) => p.nome),
    };

    if (pendentes.length === 0) {
      log("db:migrate — nenhuma migração pendente");
      return resultado;
    }

    for (const migracao of pendentes) {
      await client.query("BEGIN");
      try {
        await client.query(migracao.sql);
        await client.query(
          "INSERT INTO schema_migrations (version, nome, checksum, aplicado_em) VALUES ($1, $2, $3, $4)",
          [migracao.versao, migracao.nome, sha256(migracao.sql), new Date().toISOString()],
        );
        await client.query("COMMIT");
      } catch (erro) {
        await client.query("ROLLBACK");
        const detalhe = mascararSegredosEmTexto(
          erro instanceof Error ? erro.message : String(erro),
          opcoes.databaseUrl,
        );
        throw new Error(`Falha ao aplicar ${migracao.nome}: ${detalhe}`);
      }
      resultado.aplicadas.push(migracao.nome);
      log(`db:migrate — aplicada ${migracao.nome}`);
    }

    return resultado;
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]);
    } catch {
      // ignora se a sessão já foi encerrada
    }
    client.release();
    await conexao.fechar();
  }
}
