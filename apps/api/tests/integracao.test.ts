/**
 * Testes de integração PostgreSQL 17 — DDL real `migrations/postgres/*.sql`,
 * runner de migração, persistência entre restarts e casos de uso reais.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resumoSchema } from "orcamento-familiar-contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AuthCasos,
  AutenticacaoFalhouError,
  CartoesCasos,
  CategoriasCasos,
  ConflitoDeEstadoError,
  ContasCasos,
  JaConfiguradoError,
  LancamentoJaPagoError,
  LancamentosCasos,
  NaoEncontradoError,
  RelatoriosCasos,
} from "../src/application/index.js";
import type { Ator, Clock } from "../src/application/index.js";
import { ExportadorExtratoAdapter } from "../src/adapters/infra/exportador-extrato.js";
import { ExtratorExtratoAdapter } from "../src/adapters/infra/extrator-extrato.js";
import { ExtratorFaturaAdapter } from "../src/adapters/infra/extrator-fatura.js";
import { AuthGatewayPostgres } from "../src/adapters/persistence/auth-gateway.js";
import { Conexao } from "../src/adapters/persistence/conexao.js";
import {
  CartaoRepositorioPostgres,
  CategoriaRepositorioPostgres,
  ContaRepositorioPostgres,
  LancamentoRepositorioPostgres,
} from "../src/adapters/persistence/repositorios.js";
import { executarMigracao } from "../src/infrastructure/runner-migracao.js";
import { criarSchemaTeste } from "./helpers/pg-test.js";

const relogio: Clock = {
  agora: () => "2026-09-30T12:00:00.000Z",
  hoje: () => "2026-09-30",
};

const silencio = (): void => undefined;

describe("runner de migração PostgreSQL", () => {
  it("P1: 1ª execução aplica 0001..0005; 2ª não tem pendentes", async () => {
    const schema = await criarSchemaTeste("runner_p1");
    try {
      const logs: string[] = [];
      const opcoes = {
        databaseUrl: schema.databaseUrl,
        log: (linha: string) => logs.push(linha),
      };

      const primeira = await executarMigracao(opcoes);
      expect(primeira.aplicadas).toEqual([
        "0001_init.sql",
        "0002_cartoes_credito.sql",
        "0003_fatura_metadados.sql",
        "0004_lancamento_vencimento.sql",
        "0005_lancamento_serie.sql",
        "0006_radar_fontes_importacao.sql",
        "0007_assistente_ia.sql",
        "0008_conta_principal.sql",
        "0009_carteira_investimentos.sql",
      ]);
      expect(primeira.pendentes).toEqual([
        "0001_init.sql",
        "0002_cartoes_credito.sql",
        "0003_fatura_metadados.sql",
        "0004_lancamento_vencimento.sql",
        "0005_lancamento_serie.sql",
        "0006_radar_fontes_importacao.sql",
        "0007_assistente_ia.sql",
        "0008_conta_principal.sql",
        "0009_carteira_investimentos.sql",
      ]);

      const segunda = await executarMigracao(opcoes);
      expect(segunda.aplicadas).toEqual([]);
      expect(segunda.pendentes).toEqual([]);
      expect(logs.some((l) => l.includes("nenhuma migração pendente"))).toBe(true);

      const conn = Conexao.abrir(schema.databaseUrl);
      try {
        const res = await conn.query<{ version: string; nome: string }>(
          "SELECT version, nome FROM schema_migrations ORDER BY version",
        );
        expect(res.rows).toEqual([
          { version: "0001", nome: "0001_init.sql" },
          { version: "0002", nome: "0002_cartoes_credito.sql" },
          { version: "0003", nome: "0003_fatura_metadados.sql" },
          { version: "0004", nome: "0004_lancamento_vencimento.sql" },
          { version: "0005", nome: "0005_lancamento_serie.sql" },
          { version: "0006", nome: "0006_radar_fontes_importacao.sql" },
          { version: "0007", nome: "0007_assistente_ia.sql" },
          { version: "0008", nome: "0008_conta_principal.sql" },
          { version: "0009", nome: "0009_carteira_investimentos.sql" },
        ]);
      } finally {
        await conn.fechar();
      }
    } finally {
      await schema.limpar();
    }
  });

  it("P2: arquivo de migração editado pós-aplicação aborta com checksum", async () => {
    const dir = mkdtempSync(join(tmpdir(), "orc-pg-ck-"));
    const schema = await criarSchemaTeste("runner_p2");
    try {
      const raiz = join(dir, "repo");
      const diretorio = join(raiz, "migrations", "postgres");
      mkdirSync(diretorio, { recursive: true });
      const arquivo = join(diretorio, "0001_x.sql");
      writeFileSync(arquivo, "CREATE TABLE a (id INTEGER PRIMARY KEY);\n");

      const opcoes = {
        databaseUrl: schema.databaseUrl,
        raizRepo: raiz,
        log: silencio,
      };
      await executarMigracao(opcoes);
      writeFileSync(arquivo, "CREATE TABLE a (id INTEGER PRIMARY KEY, extra TEXT);\n");
      await expect(executarMigracao(opcoes)).rejects.toThrow(/Checksum divergente/);
    } finally {
      await schema.limpar();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("persistência: dados sobrevivem ao fechar o pool, reexecutar migrations e reabrir conexão", async () => {
    const schema = await criarSchemaTeste("persistencia");
    try {
      await executarMigracao({
        databaseUrl: schema.databaseUrl,
        log: silencio,
      });

      const conn1 = Conexao.abrir(schema.databaseUrl);
      const auth1 = new AuthCasos(new AuthGatewayPostgres(conn1, relogio), relogio);
      const contaRepo1 = new ContaRepositorioPostgres(conn1);
      const catRepo1 = new CategoriaRepositorioPostgres(conn1);
      const cartaoRepo1 = new CartaoRepositorioPostgres(conn1);
      const contas1 = new ContasCasos(contaRepo1, relogio);
      const cartoes1 = new CartoesCasos(
        cartaoRepo1,
        contaRepo1,
        catRepo1,
        new ExtratorFaturaAdapter(),
        relogio,
      );

      await auth1.primeiroAcesso({ senha: "senha-persistente-123" });
      const contaCriada = await contas1.criar(
        { usuarioId: 1 },
        { nome: "Conta Persistida", tipo: "corrente", saldoInicialCents: 250000 },
      );
      await cartoes1.criar(
        { usuarioId: 1 },
        {
          nome: "Cartão Persistido",
          bandeira: "visa",
          ultimosDigitos: "1234",
          limiteCents: 500000,
          diaFechamento: 5,
          contaPagamentoId: contaCriada.conta.id,
        },
      );
      await conn1.fechar();

      // Simula restart + nova verificação de migrations
      const recheck = await executarMigracao({
        databaseUrl: schema.databaseUrl,
        log: silencio,
      });
      expect(recheck.aplicadas).toEqual([]);

      const conn2 = Conexao.abrir(schema.databaseUrl);
      try {
        const auth2 = new AuthCasos(new AuthGatewayPostgres(conn2, relogio), relogio);
        const contas2 = new ContasCasos(new ContaRepositorioPostgres(conn2), relogio);
        const cartoes2 = new CartoesCasos(
          new CartaoRepositorioPostgres(conn2),
          new ContaRepositorioPostgres(conn2),
          new CategoriaRepositorioPostgres(conn2),
          new ExtratorFaturaAdapter(),
          relogio,
        );

        expect(await auth2.status()).toEqual({ configurado: true });
        const listaContas = await contas2.listar({ usuarioId: 1 }, { page: 1, pageSize: 10 });
        expect(listaContas.total).toBe(1);
        expect(listaContas.itens[0]?.conta.nome).toBe("Conta Persistida");

        const listaCartoes = await cartoes2.listar({ usuarioId: 1 }, { page: 1, pageSize: 10 });
        expect(listaCartoes.total).toBe(1);
        expect(listaCartoes.itens[0]?.cartao.nome).toBe("Cartão Persistido");
      } finally {
        await conn2.fechar();
      }
    } finally {
      await schema.limpar();
    }
  });
});

describe("aplicação — DDL real + casos de uso", () => {
  let schemaLimpar: () => Promise<void>;
  let conexao: Conexao;
  let auth: AuthCasos;
  let contas: ContasCasos;
  let categorias: CategoriasCasos;
  let lancamentos: LancamentosCasos;
  let relatorios: RelatoriosCasos;

  const ator: Ator = { usuarioId: 1 };

  beforeAll(async () => {
    const schema = await criarSchemaTeste("app");
    schemaLimpar = schema.limpar;
    await executarMigracao({
      databaseUrl: schema.databaseUrl,
      log: silencio,
    });
    conexao = Conexao.abrir(schema.databaseUrl);
    const contaRepo = new ContaRepositorioPostgres(conexao);
    const categoriaRepo = new CategoriaRepositorioPostgres(conexao);
    const lancamentoRepo = new LancamentoRepositorioPostgres(conexao);
    auth = new AuthCasos(new AuthGatewayPostgres(conexao, relogio), relogio);
    contas = new ContasCasos(
      contaRepo,
      relogio,
      new ExportadorExtratoAdapter(),
      new ExtratorExtratoAdapter(),
      categoriaRepo,
    );
    categorias = new CategoriasCasos(categoriaRepo, relogio);
    lancamentos = new LancamentosCasos(lancamentoRepo, contaRepo, categoriaRepo, relogio);
    relatorios = new RelatoriosCasos(lancamentoRepo, relogio);
  });

  afterAll(async () => {
    await conexao.fechar();
    await schemaLimpar();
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

    const conta = (await contas.listar(ator, { page: 1, pageSize: 10 })).itens[0]!;
    expect(conta.saldoDisponivelCents).toBe(100000 + 20000 - 3000);
    expect(conta.saldoProjetadoCents).toBe(100000 + 20000 - 3000 - 5000);

    const resumo = await relatorios.resumo(ator);
    expect(resumo.saldo).toEqual({ disponivelCents: 117000, projetadoCents: 112000 });
    expect(resumo.entradasCents).toBe(20000);
    expect(resumo.saidasCents).toBe(8000);
    expect(resumo.margemCents).toBe(12000);
    expect(resumo.porStatus).toEqual({
      pagoCents: 3000,
      pendenteCents: 5000,
      atrasadoCents: 5000,
      qtdPago: 1,
      qtdPendente: 1,
      qtdAtrasado: 1,
    });
    expect(resumo.atrasadosGlobais).toEqual({ totalCents: 5000, desde: "2026-09" });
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

    const resumoSemAtrasados = await relatorios.resumo(ator);
    expect(resumoSemAtrasados.atrasadosGlobais).toEqual({ totalCents: 0, desde: null });
    expect(() => resumoSchema.parse(resumoSemAtrasados)).not.toThrow();
  });

  it("FK: conta em uso → 409; lançamento em conta inexistente → 404", async () => {
    const lista = await contas.listar(ator, { page: 1, pageSize: 10 });
    const contaId = lista.itens[0]!.conta.id;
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

  it("regime de caixa: conta atrasada do mês anterior paga hoje entra no resumo e gráficos do mês do pagamento", async () => {
    const listaContas = await contas.listar(ator, { page: 1, pageSize: 10 });
    const contaId = listaContas.itens[0]!.conta.id;

    const atrasada = await lancamentos.criar(ator, {
      contaId,
      categoriaId: idCategoria,
      tipo: "saida",
      descricao: "Conta vencida em agosto",
      valorCents: 31250,
      data: "2026-08-30",
      contaDestinoId: null,
    });
    // Antes do pagamento, aparece em atrasadosGlobais e em 2026-08
    const antesResumoAgo = await relatorios.resumo(ator, "2026-08");
    expect(antesResumoAgo.saidasCents).toBe(31250);
    expect(antesResumoAgo.atrasadosGlobais.totalCents).toBe(31250);

    // Paga em 2026-09-15 (data do relógio de teste)
    await lancamentos.pagar(ator, atrasada.id);

    const depoisResumoAgo = await relatorios.resumo(ator, "2026-08");
    expect(depoisResumoAgo.saidasCents).toBe(0);
    expect(depoisResumoAgo.atrasadosGlobais).toEqual({ totalCents: 0, desde: null });

    const depoisResumoSet = await relatorios.resumo(ator, "2026-09");
    expect(depoisResumoSet.porStatus.pagoCents).toBe(3000 + 31250);
    expect(depoisResumoSet.saidasCents).toBe(3000 + 31250);

    const graficosSet = await relatorios.graficos(ator, "2026-09");
    const totalCatSet = graficosSet.gastosPorCategoria.reduce((s, c) => s + c.totalCents, 0);
    expect(totalCatSet).toBe(3000 + 31250);
  });

  it("data de vencimento separada da data de lançamento: persiste, lista, edita e calcula atraso pelo vencimento", async () => {
    const listaContas = await contas.listar(ator, { page: 1, pageSize: 10 });
    const contaId = listaContas.itens[0]!.conta.id;

    // Lançado hoje (2026-09-30), mas com vencimento passado (2026-09-20) -> deve contar como atrasado
    const criado = await lancamentos.criar(ator, {
      contaId,
      categoriaId: idCategoria,
      tipo: "saida",
      descricao: "Boleto condomínio",
      valorCents: 45000,
      data: "2026-09-30",
      dataVencimento: "2026-09-20",
      contaDestinoId: null,
    });
    expect(criado.data).toBe("2026-09-30");
    expect(criado.dataVencimento).toBe("2026-09-20");

    const listaPendentes = await lancamentos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_asc",
      status: "pendente",
    });
    const encontrado = listaPendentes.itens.find((i) => i.id === criado.id);
    expect(encontrado).toBeDefined();
    expect(encontrado?.data).toBe("2026-09-30");
    expect(encontrado?.dataVencimento).toBe("2026-09-20");

    const resumoAtrasado = await relatorios.resumo(ator, "2026-09");
    expect(resumoAtrasado.porStatus.atrasadoCents).toBe(45000);
    expect(resumoAtrasado.porStatus.qtdAtrasado).toBe(1);
    expect(resumoAtrasado.atrasadosGlobais).toEqual({ totalCents: 45000, desde: "2026-09" });

    // Edita o vencimento para o mês seguinte (2026-10-10) mantendo data de lançamento 2026-09-30
    const editado = await lancamentos.atualizar(ator, criado.id, {
      contaId,
      categoriaId: idCategoria,
      tipo: "saida",
      descricao: "Boleto condomínio prorrogado",
      valorCents: 45000,
      data: "2026-09-30",
      dataVencimento: "2026-10-10",
      contaDestinoId: null,
    });
    expect(editado.data).toBe("2026-09-30");
    expect(editado.dataVencimento).toBe("2026-10-10");

    const resumoSetDepois = await relatorios.resumo(ator, "2026-09");
    expect(resumoSetDepois.porStatus.atrasadoCents).toBe(0);
    expect(resumoSetDepois.atrasadosGlobais).toEqual({ totalCents: 0, desde: null });

    const resumoOut = await relatorios.resumo(ator, "2026-10");
    expect(resumoOut.saidasCents).toBe(45000);
    expect(resumoOut.porStatus.pendenteCents).toBe(45000);
    expect(resumoOut.porStatus.atrasadoCents).toBe(0);

    await lancamentos.remover(ator, criado.id);
  });

  it("recorrência mensal, parcelamento (total/parcela) e edição/exclusão por escopo", async () => {
    const contaId = (await contas.listar(ator, { page: 1, pageSize: 10 })).itens[0]!.conta.id;
    const catId = (await categorias.listar(ator, { page: 1, pageSize: 20 })).itens[0]!.id;

    // 1. Recorrente mensal (3x a partir de 2026-01-31)
    const primeiroRec = await lancamentos.criar(ator, {
      contaId,
      categoriaId: catId,
      tipo: "saida",
      descricao: "Aluguel mensal",
      valorCents: 150000,
      data: "2026-01-31",
      dataVencimento: "2026-01-31",
      contaDestinoId: null,
      repeticao: "recorrente",
      quantidadeRepeticoes: 3,
    });
    expect(primeiroRec.recorrente).toBe(true);
    expect(primeiroRec.parcelaAtual).toBe(1);
    expect(primeiroRec.parcelaTotal).toBe(3);
    expect(primeiroRec.serieId).toBeTruthy();

    const listaRec = await lancamentos.listar(ator, { page: 1, pageSize: 50, ordem: "data_asc" });
    const serieRec = listaRec.itens.filter((i) => i.serieId === primeiroRec.serieId);
    expect(serieRec).toHaveLength(3);
    expect(serieRec.map((i) => i.dataVencimento)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
    ]);

    // Paga o 1º e o 3º da série recorrente para validar que escopo "proximos" não mexe nos pagos
    await lancamentos.pagar(ator, serieRec[0]!.id);
    await lancamentos.pagar(ator, serieRec[2]!.id);

    await lancamentos.atualizar(
      ator,
      serieRec[1]!.id,
      {
        contaId,
        categoriaId: catId,
        tipo: "saida",
        descricao: "Aluguel reajustado",
        valorCents: 160000,
        data: "2026-02-28",
        dataVencimento: "2026-02-28",
        contaDestinoId: null,
      },
      "proximos",
    );

    const aposEdicao = (
      await lancamentos.listar(ator, { page: 1, pageSize: 50, ordem: "data_asc" })
    ).itens.filter((i) => i.serieId === primeiroRec.serieId);
    expect(aposEdicao[0]!.descricao).toBe("Aluguel mensal");
    expect(aposEdicao[0]!.valorCents).toBe(150000);
    expect(aposEdicao[1]!.descricao).toBe("Aluguel reajustado");
    expect(aposEdicao[1]!.valorCents).toBe(160000);
    expect(aposEdicao[2]!.descricao).toBe("Aluguel mensal"); // pago não é alterado

    // Exclusão por escopo "proximos" a partir do 2º: remove apenas o 2º (pendente), preserva 1º e 3º (pagos)
    await lancamentos.remover(ator, serieRec[1]!.id, "proximos");
    const aposExclusaoRec = (
      await lancamentos.listar(ator, { page: 1, pageSize: 50, ordem: "data_asc" })
    ).itens.filter((i) => i.serieId === primeiroRec.serieId);
    expect(aposExclusaoRec.map((i) => i.parcelaAtual)).toEqual([1, 3]);

    // 2. Parcelado com modo "total" (divisão exata de centavos: 10000 em 3x)
    const primeiroParcTotal = await lancamentos.criar(ator, {
      contaId,
      categoriaId: catId,
      tipo: "saida",
      descricao: "Geladeira",
      valorCents: 10000,
      data: "2026-04-10",
      dataVencimento: "2026-04-15",
      contaDestinoId: null,
      repeticao: "parcelado",
      quantidadeRepeticoes: 3,
      modoValorParcelado: "total",
    });
    const serieParcTotal = (
      await lancamentos.listar(ator, { page: 1, pageSize: 50, ordem: "data_asc" })
    ).itens.filter((i) => i.serieId === primeiroParcTotal.serieId);
    expect(serieParcTotal).toHaveLength(3);
    expect(serieParcTotal.every((i) => i.recorrente === false)).toBe(true);
    expect(serieParcTotal.map((i) => i.valorCents)).toEqual([3334, 3333, 3333]);
    expect(serieParcTotal.map((i) => i.dataVencimento)).toEqual([
      "2026-04-15",
      "2026-05-15",
      "2026-06-15",
    ]);

    // Exclui apenas a 2ª parcela ("unico")
    await lancamentos.remover(ator, serieParcTotal[1]!.id, "unico");
    const aposUnico = (
      await lancamentos.listar(ator, { page: 1, pageSize: 50, ordem: "data_asc" })
    ).itens.filter((i) => i.serieId === primeiroParcTotal.serieId);
    expect(aposUnico.map((i) => i.parcelaAtual)).toEqual([1, 3]);

    // 3. Parcelado com modo "parcela" (5000 em 2x -> 5000 cada)
    const primeiroParcValor = await lancamentos.criar(ator, {
      contaId,
      categoriaId: catId,
      tipo: "saida",
      descricao: "Curso",
      valorCents: 5000,
      data: "2026-07-01",
      dataVencimento: "2026-07-05",
      contaDestinoId: null,
      repeticao: "parcelado",
      quantidadeRepeticoes: 2,
      modoValorParcelado: "parcela",
    });
    const serieParcValor = (
      await lancamentos.listar(ator, { page: 1, pageSize: 50, ordem: "data_asc" })
    ).itens.filter((i) => i.serieId === primeiroParcValor.serieId);
    expect(serieParcValor.map((i) => i.valorCents)).toEqual([5000, 5000]);
  });

  it("extrato de conta por mês e período, filtro de status e saldo acumulado linha a linha", async () => {
    const contaA = await contas.criar(ator, { nome: "Conta Extrato", tipo: "corrente", saldoInicialCents: 10000 });
    const contaB = await contas.criar(ator, { nome: "Poupança Extrato", tipo: "poupanca", saldoInicialCents: 0 });
    const cats = await categorias.listar(ator, { page: 1, pageSize: 20 });
    const catId = cats.itens[0]!.id;

    // Movimento antes do mês (em 2026-08, pendente) — compõe saldo anterior de 2026-09
    await lancamentos.criar(ator, {
      contaId: contaA.conta.id,
      categoriaId: catId,
      tipo: "entrada",
      descricao: "Depósito agosto",
      valorCents: 5000,
      data: "2026-08-20",
      contaDestinoId: null,
    });

    // Movimentos em 2026-09 (relogio.hoje = 2026-09-30): entrada paga, saída pendente e transferência paga
    const entSet = await lancamentos.criar(ator, {
      contaId: contaA.conta.id,
      categoriaId: catId,
      tipo: "entrada",
      descricao: "Salário set",
      valorCents: 40000,
      data: "2026-09-05",
      contaDestinoId: null,
    });
    await lancamentos.pagar(ator, entSet.id);

    await lancamentos.criar(ator, {
      contaId: contaA.conta.id,
      categoriaId: catId,
      tipo: "saida",
      descricao: "Luz pendente",
      valorCents: 12000,
      data: "2026-09-10",
      contaDestinoId: null,
    });

    const transf = await lancamentos.criar(ator, {
      contaId: contaA.conta.id,
      categoriaId: catId,
      tipo: "transferencia",
      descricao: "Reserva poupança",
      valorCents: 8000,
      data: "2026-09-15",
      contaDestinoId: contaB.conta.id,
    });
    await lancamentos.pagar(ator, transf.id);

    // 1. Por mês (todos)
    const extTodos = await contas.extrato(ator, { contaId: contaA.conta.id, m: "2026-09", status: "todos" });
    expect(extTodos.periodo.modo).toBe("mes");
    expect(extTodos.resumo.saldoAnteriorCents).toBe(15000);
    expect(extTodos.resumo.totalEntradasCents).toBe(40000);
    expect(extTodos.resumo.totalSaidasCents).toBe(20000);
    expect(extTodos.resumo.saldoFinalCents).toBe(35000);
    expect(extTodos.movimentos.map((m) => m.saldoAposCents)).toEqual([3000, 43000, 35000]);
    expect(extTodos.movimentos[2]!.contaContraparteNome).toBe("Poupança Extrato");

    // 2. Somente efetivados (pago)
    const extPago = await contas.extrato(ator, { contaId: contaA.conta.id, m: "2026-09", status: "pago" });
    expect(extPago.resumo.saldoAnteriorCents).toBe(10000);
    expect(extPago.resumo.saldoFinalCents).toBe(42000);
    expect(extPago.movimentos).toHaveLength(2);

    // 3. Por período personalizado (2026-08-01 a 2026-09-15)
    const extPeriodo = await contas.extrato(ator, {
      contaId: contaA.conta.id,
      dataInicio: "2026-08-01",
      dataFim: "2026-09-15",
      status: "todos",
    });
    expect(extPeriodo.periodo.modo).toBe("periodo");
    expect(extPeriodo.resumo.saldoAnteriorCents).toBe(10000);
    expect(extPeriodo.resumo.saldoFinalCents).toBe(3000);
    expect(extPeriodo.movimentos).toHaveLength(2);

    // 4. Isolamento de dono
    await expect(
      contas.extrato({ usuarioId: ator.usuarioId + 999 }, { contaId: contaA.conta.id, m: "2026-09" }),
    ).rejects.toThrow(/não encontrad/i);
  });

  it("consolida compras de cartão em fatura no extrato e importa OFX com deduplicação", async () => {
    const conta = await contas.criar(ator, { nome: "Conta Cartão + OFX", tipo: "corrente", saldoInicialCents: 0 });
    const cats = await categorias.listar(ator, { page: 1, pageSize: 20 });
    const catId = cats.itens[0]!.id;

    // Cria cartão vinculado à conta e importa 2 compras na fatura 2026-10
    const cartaoRepo = new CartaoRepositorioPostgres(conexao);
    const cartoes = new CartoesCasos(
      cartaoRepo,
      new ContaRepositorioPostgres(conexao),
      new CategoriaRepositorioPostgres(conexao),
      new ExtratorFaturaAdapter(),
      relogio,
    );
    const card = await cartoes.criar(ator, {
      nome: "Nubank Extrato",
      bandeira: "mastercard",
      ultimosDigitos: "9988",
      limiteCents: 500000,
      diaFechamento: 10,
      contaPagamentoId: conta.conta.id,
    });
    await cartoes.confirmarImportacao(ator, card.cartao.id, {
      arquivoHash: "hash-fatura-extrato",
      arquivoNome: "fatura.csv",
      fonte: "csv",
      competencia: "2026-10",
      dataVencimento: "2026-10-20",
      itens: [
        { chaveDedup: "card-item-1", data: "2026-10-02", descricao: "Compra A", valorCents: 3000, categoriaId: catId },
        { chaveDedup: "card-item-2", data: "2026-10-05", descricao: "Compra B", valorCents: 7000, categoriaId: catId },
      ],
    });

    const extFatura = await contas.extrato(ator, { contaId: conta.conta.id, m: "2026-10", status: "todos" });
    expect(extFatura.movimentos).toHaveLength(1);
    expect(extFatura.movimentos[0]!.faturaAgrupada?.quantidadeItens).toBe(2);
    expect(extFatura.movimentos[0]!.valorCents).toBe(10000);

    // Importa OFX na mesma conta e valida deduplicação
    const ofx = [
      "OFXHEADER:100",
      "<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>",
      "<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261010120000<TRNAMT>500.00<FITID>EXT-1<MEMO>Pix Recebido</STMTTRN>",
      "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261012120000<TRNAMT>-150.00<FITID>EXT-2<MEMO>Supermercado</STMTTRN>",
      "</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>",
    ].join("\n");

    const previa1 = await contas.previaImportacaoExtrato(ator, conta.conta.id, {
      nome: "banco.ofx",
      buffer: Buffer.from(ofx, "utf8"),
    });
    expect(previa1.totalLidos).toBe(2);
    expect(previa1.totalDuplicados).toBe(0);

    const conf = await contas.confirmarImportacaoExtrato(ator, conta.conta.id, {
      arquivoHash: previa1.arquivoHash,
      arquivoNome: previa1.arquivoNome,
      fonte: previa1.fonte,
      jaPago: true,
      itens: previa1.itens.map((i) => ({
        chaveDedup: i.chaveDedup,
        data: i.data,
        tipo: i.tipo,
        descricao: i.descricao,
        valorCents: i.valorCents,
        categoriaId: i.categoriaSugeridaId,
      })),
    });
    expect(conf.importados).toBe(2);
    expect(conf.totalEntradasCents).toBe(50000);
    expect(conf.totalSaidasCents).toBe(15000);

    // Reimportar mesmo OFX marca os 2 como duplicados
    const previa2 = await contas.previaImportacaoExtrato(ator, conta.conta.id, {
      nome: "banco.ofx",
      buffer: Buffer.from(ofx, "utf8"),
    });
    expect(previa2.totalDuplicados).toBe(2);
  });
});
