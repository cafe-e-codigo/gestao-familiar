import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AuthCasos,
  CategoriasCasos,
  ContasCasos,
  LancamentosCasos,
  RelatoriosCasos,
} from "../src/application";
import type { Ator, Clock } from "../src/application";
import { AuthGatewayPostgres } from "../src/adapters/persistence/auth-gateway";
import { Conexao } from "../src/adapters/persistence/conexao";
import {
  CategoriaRepositorioPostgres,
  ContaRepositorioPostgres,
  LancamentoRepositorioPostgres,
} from "../src/adapters/persistence/repositorios";
import { executarMigracao } from "../src/infrastructure/runner-migracao";
import { criarSchemaTeste } from "./helpers/pg-test";

const relogio: Clock = {
  agora: () => "2026-12-06T12:00:00.000Z",
  hoje: () => "2026-12-06",
};

describe("Visão Geral por conta, conta principal e saldo projetado do mês", () => {
  let conexao: Conexao;
  let limpar: () => Promise<void>;
  let contas: ContasCasos;
  let categorias: CategoriasCasos;
  let lancamentos: LancamentosCasos;
  let relatorios: RelatoriosCasos;
  let ator: Ator;

  beforeAll(async () => {
    const schema = await criarSchemaTeste("visao_geral_conta");
    limpar = schema.limpar;
    await executarMigracao({
      databaseUrl: schema.databaseUrl,
      raizRepo: process.cwd(),
      log: () => undefined,
    });
    conexao = Conexao.abrir(schema.databaseUrl);

    const authGw = new AuthGatewayPostgres(conexao, relogio);
    const contaRepo = new ContaRepositorioPostgres(conexao);
    const catRepo = new CategoriaRepositorioPostgres(conexao);
    const lancRepo = new LancamentoRepositorioPostgres(conexao);

    const auth = new AuthCasos(authGw);
    contas = new ContasCasos(contaRepo, relogio);
    categorias = new CategoriasCasos(catRepo, relogio);
    lancamentos = new LancamentosCasos(lancRepo, contaRepo, catRepo, relogio);
    relatorios = new RelatoriosCasos(lancRepo, relogio);

    const sessao = await auth.primeiroAcesso({ usuario: "familia", senha: "senha-forte-123" });
    ator = await auth.verificarSessao(sessao.token);
  });

  afterAll(async () => {
    await conexao.fechar();
    await limpar();
  });

  it("garante apenas 1 conta principal e calcula resumo/lançamentos isolados por conta com projetado do mês", async () => {
    const itau = await contas.criar(ator, {
      nome: "Itau",
      tipo: "corrente",
      saldoInicialCents: 100_000, // R$ 1.000,00
      principal: true,
    });
    const pj = await contas.criar(ator, {
      nome: "Itau Empresas",
      tipo: "corrente",
      saldoInicialCents: 50_000, // R$ 500,00
      principal: false,
    });
    expect(itau.conta.principal).toBe(true);
    expect(pj.conta.principal).toBe(false);

    // Trocar principal para pj e voltar para itau
    await contas.atualizar(ator, {
      id: pj.conta.id,
      nome: pj.conta.nome,
      tipo: pj.conta.tipo,
      saldoInicialCents: 50_000,
      principal: true,
    });
    let lista = await contas.listar(ator, { page: 1, pageSize: 10 });
    expect(lista.itens.find((c) => c.conta.id === pj.conta.id)?.conta.principal).toBe(true);
    expect(lista.itens.find((c) => c.conta.id === itau.conta.id)?.conta.principal).toBe(false);

    await contas.atualizar(ator, {
      id: itau.conta.id,
      nome: itau.conta.nome,
      tipo: itau.conta.tipo,
      saldoInicialCents: 100_000,
      principal: true,
    });
    lista = await contas.listar(ator, { page: 1, pageSize: 10 });
    expect(lista.itens.find((c) => c.conta.id === itau.conta.id)?.conta.principal).toBe(true);
    expect(lista.itens.find((c) => c.conta.id === pj.conta.id)?.conta.principal).toBe(false);

    const catId = (await categorias.listar(ator, { page: 1, pageSize: 10 })).itens[0]!.id;

    // Saída paga no Itaú em 2026-12: -30.000 (disponível Itaú = 70.000)
    await lancamentos.criar(ator, {
      contaId: itau.conta.id,
      contaDestinoId: null,
      categoriaId: catId,
      tipo: "saida",
      descricao: "Mercado",
      valorCents: 30_000,
      data: "2026-12-05",
      jaPago: true,
    });

    // Transferência paga do Itaú para PJ: -20.000 no Itaú, +20.000 no PJ
    // (disponível Itaú = 50.000; disponível PJ = 70.000; consolidado = 120.000)
    await lancamentos.criar(ator, {
      contaId: itau.conta.id,
      contaDestinoId: pj.conta.id,
      categoriaId: catId,
      tipo: "transferencia",
      descricao: "Aporte PJ",
      valorCents: 20_000,
      data: "2026-12-06",
      jaPago: true,
    });

    // Lançamento pendente no Itaú em 2027-01 (-40.000): NÃO deve afetar projetado de 2026-12!
    await lancamentos.criar(ator, {
      contaId: itau.conta.id,
      contaDestinoId: null,
      categoriaId: catId,
      tipo: "saida",
      descricao: "Seguro Jan/2027",
      valorCents: 40_000,
      data: "2027-01-10",
      jaPago: false,
    });

    const resumoItau = await relatorios.resumo(ator, "2026-12", itau.conta.id);
    expect(resumoItau.saldo.disponivelCents).toBe(50_000);
    expect(resumoItau.saldo.projetadoCents).toBe(50_000);
    expect(resumoItau.saidasCents).toBe(50_000); // 30.000 saída + 20.000 transferência enviada

    const resumoPj = await relatorios.resumo(ator, "2026-12", pj.conta.id);
    expect(resumoPj.saldo.disponivelCents).toBe(70_000);
    expect(resumoPj.saldo.projetadoCents).toBe(70_000);
    expect(resumoPj.entradasCents).toBe(20_000); // transferência recebida

    const resumoConsolidado = await relatorios.resumo(ator, "2026-12");
    expect(resumoConsolidado.saldo.disponivelCents).toBe(120_000);
    expect(resumoConsolidado.saldo.projetadoCents).toBe(120_000);

    const lancsPj = await lancamentos.listar(ator, {
      page: 1,
      pageSize: 10,
      ordem: "data_desc",
      contaId: pj.conta.id,
    });
    expect(lancsPj.total).toBe(1);
    expect(lancsPj.itens[0]!.descricao).toBe("Aporte PJ");
  });
});
