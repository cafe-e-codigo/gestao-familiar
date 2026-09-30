/**
 * Testes de integração — DDL real `migrations/sqlite/0001_init.sql` aplicado
 * pelo runner de verdade, better-sqlite3 real, casos de uso reais.
 * Cobre: provas do runner P1/P4 (SPEC-TECH §9) + R1 (saldos derivados) +
 * R2-amend + fronteira de sessão do primeiro acesso (INC-7).
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { resumoSchema } from "@orcamento-familiar/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AuthCasos,
  CategoriasCasos,
  ContasCasos,
  JaConfiguradoError,
  LancamentosCasos,
  LancamentoJaPagoError,
  NaoEncontradoError,
  AutenticacaoFalhouError,
  ConflitoDeEstadoError,
  RelatoriosCasos,
} from "../src/application";
import type { Ator, Clock } from "../src/application";
import { AuthGatewaySqlite } from "../src/adapters/persistence/auth-gateway";
import { Conexao } from "../src/adapters/persistence/conexao";
import {
  CategoriaRepositorioSqlite,
  ContaRepositorioSqlite,
  LancamentoRepositorioSqlite,
} from "../src/adapters/persistence/repositorios";
import { executarMigracao } from "../src/infrastructure/runner-migracao";

const relogio: Clock = {
  agora: () => "2026-09-30T12:00:00.000Z",
  hoje: () => "2026-09-30",
};

const silencio = (): void => undefined;

describe("runner de migração (SPEC-TECH §9 P1/P4)", () => {
  it("P1: 1ª execução aplica 0001 com snapshot; 2ª não tem pendentes", () => {
    const dir = mkdtempSync(join(tmpdir(), "orc-runner-"));
    try {
      const logs: string[] = [];
      const databaseUrl = `file:${join(dir, "app.db")}`;
      const opcoes = {
        databaseUrl,
        raizRepo: process.cwd(),
        backupDir: join(dir, "backups"),
        log: (linha: string) => logs.push(linha),
      };

      const primeira = executarMigracao(opcoes);
      expect(primeira.aplicadas).toEqual(["0001_init.sql"]);
      expect(primeira.pendentes).toEqual(["0001_init.sql"]);
      expect(primeira.snapshots).toHaveLength(1);
      // §4.4 linha 1390: app-<NNNN>-<YYYYMMDDTHHMMSS>.db (ordem cronológica lexical)
      expect(primeira.snapshots[0]!.match(/app-0001-\d{8}T\d{6}\.db$/)).toBeTruthy();

      const segunda = executarMigracao(opcoes);
      expect(segunda.aplicadas).toEqual([]);
      expect(segunda.pendentes).toEqual([]);
      expect(logs.some((l) => l.includes("nenhuma migração pendente"))).toBe(true);

      // §859: 4 colunas na ordem literal da spec (db criado pelo runner).
      const db = new Database(join(dir, "app.db"));
      const colunas = (
        db.pragma("table_info(schema_migrations)") as { name: string }[]
      ).map((c) => c.name);
      expect(colunas).toEqual(["version", "nome", "checksum", "aplicado_em"]);
      expect(
        db.prepare("SELECT version, nome FROM schema_migrations").get(),
      ).toEqual({ version: "0001", nome: "0001_init.sql" });
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("P4: 6 snapshots ⇒ prune mantém os 5 mais recentes (logado), manual sobrevive", () => {
    const dir = mkdtempSync(join(tmpdir(), "orc-prune-"));
    try {
      const raiz = join(dir, "repo");
      const diretorio = join(raiz, "migrations", "sqlite");
      mkdirSync(diretorio, { recursive: true });
      for (let i = 1; i <= 6; i++) {
        const versao = String(i).padStart(4, "0");
        writeFileSync(
          join(diretorio, `${versao}_teste${i}.sql`),
          `CREATE TABLE t${i} (id INTEGER PRIMARY KEY);\n`,
        );
      }

      // Backup manual no mesmo BACKUP_DIR (futuro db:backup) — padrão
      // `<db>-<ts>.db` sem NNNN: o prune do runner NÃO pode casá-lo (linha 1394).
      const dirBackups = join(raiz, "backups");
      mkdirSync(dirBackups, { recursive: true });
      writeFileSync(join(dirBackups, "p4-1790700000000.db"), "manual\n");

      const logs: string[] = [];
      const resultado = executarMigracao({
        databaseUrl: `file:${join(dir, "p4.db")}`,
        raizRepo: raiz,
        backupDir: dirBackups,
        log: (linha) => logs.push(linha),
      });

      expect(resultado.aplicadas).toHaveLength(6);
      const arquivos = readdirSync(dirBackups);
      expect(arquivos.filter((n) => /^p4-\d{4}-/.test(n))).toHaveLength(5);
      expect(arquivos).toContain("p4-1790700000000.db"); // sobrevive ao prune
      expect(arquivos).toHaveLength(6);
      expect(logs.some((l) => l.includes("prune"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("P2: arquivo de migração editado pós-aplicação aborta com checksum", () => {
    const dir = mkdtempSync(join(tmpdir(), "orc-checksum-"));
    try {
      const raiz = join(dir, "repo");
      const diretorio = join(raiz, "migrations", "sqlite");
      mkdirSync(diretorio, { recursive: true });
      const arquivo = join(diretorio, "0001_x.sql");
      writeFileSync(arquivo, "CREATE TABLE a (id INTEGER PRIMARY KEY);\n");

      const opcoes = {
        databaseUrl: `file:${join(dir, "ck.db")}`,
        raizRepo: raiz,
        backupDir: join(raiz, "backups"),
        log: silencio,
      };
      executarMigracao(opcoes);
      writeFileSync(arquivo, "CREATE TABLE a (id INTEGER PRIMARY KEY, extra TEXT);\n");
      expect(() => executarMigracao(opcoes)).toThrow(/Checksum divergente/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("upgrade: ledger pré-coluna `nome` (3 colunas) ganha a 4a sem perder linhas", () => {
    const dir = mkdtempSync(join(tmpdir(), "orc-upgrade-"));
    try {
      const databaseUrl = `file:${join(dir, "app.db")}`;
      const caminho = databaseUrl.replace(/^file:/, "");

      // Reproduz o data/app.db legado: schema_migrations de 3 colunas (§859
      // manda 4 — o IF NOT EXISTS não altera tabela existente).
      const legado = new Database(caminho);
      legado.exec(`CREATE TABLE schema_migrations (
        version TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        aplicado_em TEXT NOT NULL
      )`);
      const sql = readFileSync(
        join(process.cwd(), "migrations", "sqlite", "0001_init.sql"),
        "utf8",
      );
      legado
        .prepare(
          "INSERT INTO schema_migrations (version, checksum, aplicado_em) VALUES (?, ?, ?)",
        )
        .run("0001", createHash("sha256").update(sql).digest("hex"), "2026-09-01T00:00:00.000Z");
      legado.close();

      const logs: string[] = [];
      const resultado = executarMigracao({
        databaseUrl,
        raizRepo: process.cwd(),
        backupDir: join(dir, "backups"),
        log: (linha) => logs.push(linha),
      });

      // 0001 já constava no ledger: nada pendente, nada re-aplicado.
      expect(resultado.aplicadas).toEqual([]);
      expect(resultado.pendentes).toEqual([]);
      expect(logs.some((l) => l.includes("upgrade"))).toBe(true);

      const verificado = new Database(caminho);
      // Upgrade anexa a coluna no fim (SQLite não reordena) — as 4 da §859
      // precisam EXISTIR com o ledger preservado; ordem física só na criação nova.
      const colunas = (
        verificado.pragma("table_info(schema_migrations)") as { name: string }[]
      ).map((c) => c.name);
      expect([...colunas].sort()).toEqual([
        "aplicado_em",
        "checksum",
        "nome",
        "version",
      ]);
      expect(
        verificado.prepare("SELECT version, nome FROM schema_migrations").get(),
      ).toEqual({ version: "0001", nome: "0001_init.sql" }); // backfill
      verificado.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("aplicação — DDL real + casos de uso", () => {
  let dir: string;
  let conexao: Conexao;
  let auth: AuthCasos;
  let contas: ContasCasos;
  let categorias: CategoriasCasos;
  let lancamentos: LancamentosCasos;
  let relatorios: RelatoriosCasos;

  const ator: Ator = { usuarioId: 1 };

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "orc-app-"));
    const databaseUrl = `file:${join(dir, "app.db")}`;
    executarMigracao({
      databaseUrl,
      raizRepo: process.cwd(),
      backupDir: join(dir, "backups"),
      log: silencio,
    });
    conexao = Conexao.abrir(databaseUrl);
    auth = new AuthCasos(new AuthGatewaySqlite(conexao, relogio), relogio);
    contas = new ContasCasos(new ContaRepositorioSqlite(conexao), relogio);
    categorias = new CategoriasCasos(new CategoriaRepositorioSqlite(conexao), relogio);
    lancamentos = new LancamentosCasos(new LancamentoRepositorioSqlite(conexao), relogio);
    relatorios = new RelatoriosCasos(new LancamentoRepositorioSqlite(conexao), relogio);
  });

  afterAll(() => {
    conexao.fechar();
    rmSync(dir, { recursive: true, force: true });
  });

  it("primeiro-acesso (INC-7): cria as 8 categorias e é one-shot", async () => {
    expect(await auth.status()).toEqual({ configurado: false });

    await auth.primeiroAcesso({ senha: "senha-forte-123" });

    expect(await auth.status()).toEqual({ configurado: true });
    const lista = await categorias.listar(ator, { page: 1, pageSize: 20 });
    expect(lista.total).toBe(8);
    expect(lista.itens.map((c) => c.nome)).toEqual([
      "Outros",
      "Renda",
      "Renda extra",
      "Alimentação",
      "Moradia",
      "Transporte",
      "Assinaturas",
      "Saúde",
    ]);
    expect(lista.itens.every((c) => c.padrao)).toBe(true);

    await expect(auth.primeiroAcesso({ senha: "outra-senha-456" })).rejects.toThrow(
      JaConfiguradoError,
    );
  });

  it("login: senha errada → 401 genérico; certa cria sessão; logout revoga", async () => {
    await expect(auth.login({ usuario: "Usuário", senha: "errada" })).rejects.toThrow(
      AutenticacaoFalhouError,
    );
    await expect(auth.login({ usuario: "outro", senha: "senha-forte-123" })).rejects.toThrow(
      AutenticacaoFalhouError,
    );

    const sessao = await auth.login({ usuario: "Usuário", senha: "senha-forte-123" });
    expect(sessao.token.length).toBeGreaterThan(20);
    expect(await auth.verificarSessao(sessao.token)).toEqual({ usuarioId: 1 });

    await auth.logout(sessao.token);
    await expect(auth.verificarSessao(sessao.token)).rejects.toThrow(AutenticacaoFalhouError);
  });

  it("conta: criar devolve saldos iniciais derivados (R1)", async () => {
    const conta = await contas.criar(ator, {
      nome: "Nubank",
      tipo: "corrente",
      saldoInicialCents: 100000,
    });
    expect(conta.conta.id).toBeGreaterThan(0);
    expect(conta.saldoDisponivelCents).toBe(100000);
    expect(conta.saldoProjetadoCents).toBe(100000);
  });

  let idPendente = 0;
  let idCategoria = 0;

  it("R1 (piso D3): saldos derivados pago × projetado + resumo do mês", async () => {
    const listaCategorias = await categorias.listar(ator, { page: 1, pageSize: 20 });
    idCategoria = listaCategorias.itens[0]!.id;
    const contasLista = await contas.listar(ator, { page: 1, pageSize: 10 });
    const contaId = contasLista.itens[0]!.conta.id;

    // 3 lançamentos de 2026-09: pendente atrasado, saída paga, entrada paga.
    const pendente = await lancamentos.criar(ator, {
      contaId,
      categoriaId: idCategoria,
      tipo: "saida",
      descricao: "Mercado",
      valorCents: 5000,
      data: "2026-09-01",
      contaDestinoId: null,
    });
    idPendente = pendente.id;

    const pagoSaida = await lancamentos.criar(ator, {
      contaId,
      categoriaId: idCategoria,
      tipo: "saida",
      descricao: "Conta de luz",
      valorCents: 3000,
      data: "2026-09-05",
      contaDestinoId: null,
    });
    await lancamentos.pagar(ator, pagoSaida.id);

    const pagoEntrada = await lancamentos.criar(ator, {
      contaId,
      categoriaId: idCategoria,
      tipo: "entrada",
      descricao: "Salário",
      valorCents: 20000,
      data: "2026-09-10",
      contaDestinoId: null,
    });
    await lancamentos.pagar(ator, pagoEntrada.id);

    // Saldo da conta: disponível = só pagos; projetado = pagos + pendentes.
    const conta = (await contas.listar(ator, { page: 1, pageSize: 10 })).itens[0]!;
    expect(conta.saldoDisponivelCents).toBe(100000 + 20000 - 3000);
    expect(conta.saldoProjetadoCents).toBe(100000 + 20000 - 3000 - 5000);

    const resumo = await relatorios.resumo(ator);
    expect(resumo.saldo).toEqual({ disponivelCents: 117000, projetadoCents: 112000 });
    expect(resumo.entradasCents).toBe(20000);
    expect(resumo.saidasCents).toBe(8000);
    expect(resumo.margemCents).toBe(12000);
    // porStatus = despesas da competência (§3.2-c).
    expect(resumo.porStatus).toEqual({
      pagoCents: 3000,
      pendenteCents: 5000,
      atrasadoCents: 5000,
      qtdPago: 1,
      qtdPendente: 1,
      qtdAtrasado: 1,
    });
    // atrasadosGlobais = global, sem filtro de tipo (SPEC-PROD §2.1); `desde`
    // é YYYY-MM (contrato relatorios.ts:44 + spec:656), não a data cheia de MIN.
    expect(resumo.atrasadosGlobais).toEqual({ totalCents: 5000, desde: "2026-09" });
    // Conformidade: o objeto inteiro passa no Zod publicado (e2e pre-T5).
    expect(() => resumoSchema.parse(resumo)).not.toThrow();
  });

  it("R2-amend: pago não edita nem exclui; desfazer pagamento libera", async () => {
    const editado = await lancamentos.atualizar(ator, idPendente, {
      contaId: (await contas.listar(ator, { page: 1, pageSize: 10 })).itens[0]!.conta.id,
      categoriaId: idCategoria,
      tipo: "saida",
      descricao: "Mercado editado",
      valorCents: 5000,
      data: "2026-09-01",
      contaDestinoId: null,
    });
    expect(editado.status).toBe("pendente");

    const pago = await lancamentos.pagar(ator, idPendente);
    expect(pago.status).toBe("pago");

    const contaId = (await contas.listar(ator, { page: 1, pageSize: 10 })).itens[0]!.conta.id;
    const dados = {
      contaId,
      categoriaId: idCategoria,
      tipo: "saida" as const,
      descricao: "X",
      valorCents: 5000,
      data: "2026-09-01",
      contaDestinoId: null,
    };
    await expect(lancamentos.atualizar(ator, idPendente, dados)).rejects.toThrow(
      LancamentoJaPagoError,
    );
    await expect(lancamentos.remover(ator, idPendente)).rejects.toThrow(LancamentoJaPagoError);

    await lancamentos.desfazerPagamento(ator, idPendente);
    await expect(lancamentos.remover(ator, idPendente)).resolves.toBeUndefined();

    // Contrato: sem atrasados => total 0 e desde null (relatorios.ts:38).
    const resumoSemAtrasados = await relatorios.resumo(ator);
    expect(resumoSemAtrasados.atrasadosGlobais).toEqual({ totalCents: 0, desde: null });
    expect(() => resumoSchema.parse(resumoSemAtrasados)).not.toThrow();
  });

  it("FK: conta em uso → 409; lançamento em conta inexistente → 404", async () => {
    const lista = await contas.listar(ator, { page: 1, pageSize: 10 });
    const contaId = lista.itens[0]!.conta.id;
    // ainda restam lançamentos na conta (saída paga + entrada paga)
    await expect(contas.remover(ator, contaId)).rejects.toThrow(ConflitoDeEstadoError);

    await expect(
      lancamentos.criar(ator, {
        contaId: 999999,
        categoriaId: idCategoria,
        tipo: "saida",
        descricao: "Fantasma",
        valorCents: 100,
        data: "2026-09-10",
        contaDestinoId: null,
      }),
    ).rejects.toThrow(NaoEncontradoError);
  });

  it("listagem: ordenação canônica desc + filtro de status", async () => {
    const todas = await lancamentos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_desc",
    });
    expect(todas.total).toBe(2);
    expect(todas.itens.map((l) => l.data)).toEqual(["2026-09-10", "2026-09-05"]);
    expect(todas.itens[0]!.status).toBe("pago");

    const pendentes = await lancamentos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_desc",
      status: "pendente",
    });
    expect(pendentes.total).toBe(0);

    const pagosAsc = await lancamentos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_asc",
      status: "pago",
    });
    expect(pagosAsc.itens.map((l) => l.data)).toEqual(["2026-09-05", "2026-09-10"]);
  });
});
