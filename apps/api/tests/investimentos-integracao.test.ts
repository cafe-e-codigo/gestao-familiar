/**
 * Testes de integração do módulo de Carteira de Investimentos:
 * - PostgreSQL 17 real com schema isolado (migrations 0001..0009)
 * - Borda HTTP real via NestJS (`configurarApp`), Zod, Auth, CRUD, Carteira, Risco e Sincronização
 * - Parsers BCB SGS / Olinda / Tesouro Direto / Yahoo Finance v8
 * - Degradação graciosa do ProvedorMercadoCompostoAdapter e abertura do CircuitBreaker
 */
import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CircuitBreaker } from "../src/adapters/http/circuit-breaker.js";
import {
  BcbSgsOlindaAdapter,
  parsearOlindaFocus,
  parsearOlindaPtax,
  parsearSerieBcbSgs,
} from "../src/adapters/http/mercado/bcb-sgs-olinda.adapter.js";
import {
  parsearYahooChart,
  resolverSimboloYahoo,
} from "../src/adapters/http/mercado/cotacoes-mercado.adapter.js";
import { ProvedorMercadoCompostoAdapter } from "../src/adapters/http/mercado/provedor-mercado-composto.adapter.js";
import { parsearCsvTesouroDireto } from "../src/adapters/http/mercado/tesouro-direto.adapter.js";
import { Conexao } from "../src/adapters/persistence/conexao.js";
import {
  CarteiraRepositorioPostgres,
  SerieMercadoRepositorioPostgres,
} from "../src/adapters/persistence/investimentos-repositorio.js";
import {
  InvestimentosCasos,
  ServicoIndisponivelError,
} from "../src/application/index.js";
import type { Clock, ProvedorDadosMercado } from "../src/application/index.js";
import { AppModule } from "../dist/infrastructure/app.module.js";
import { configurarApp } from "../dist/infrastructure/app.config.js";
import { executarMigracao } from "../src/infrastructure/runner-migracao.js";
import { criarSchemaTeste } from "./helpers/pg-test.js";

describe("Carteira de Investimentos — integração HTTP + PostgreSQL + Market Data", () => {
  let limparSchema: () => Promise<void>;
  let databaseUrl: string;
  let app: INestApplication;
  let baseUrl: string;
  let cookieSessao = "";

  beforeAll(async () => {
    const schema = await criarSchemaTeste("investimentos");
    limparSchema = schema.limpar;
    databaseUrl = schema.databaseUrl;

    await executarMigracao({
      databaseUrl,
      log: () => {},
    });

    process.env.DATABASE_URL = databaseUrl;
    process.env.COOKIE_SECURE = "false";

    app = await NestFactory.create(AppModule, { logger: false });
    configurarApp(app, { maxTentativasAuth: 50 });
    await app.listen(0, "127.0.0.1");
    const addr = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const resAuth = await fetch(`${baseUrl}/api/auth/primeiro-acesso`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ senha: "senha-investimentos-123" }),
    });
    expect(resAuth.status).toBe(200);
    cookieSessao = (resAuth.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(cookieSessao).toMatch(/^sessao=/);
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    if (app) await app.close();
    if (limparSchema) await limparSchema();
  });

  it("CRUD de ativos e operações, cálculo de carteira e risco via HTTP", async () => {
    // 1. Sem sessão -> 401
    const semSessao = await fetch(`${baseUrl}/api/investimentos/carteira`);
    expect(semSessao.status).toBe(401);

    // 2. Payload inválido -> 400 Zod
    const invalido = await fetch(`${baseUrl}/api/investimentos/ativos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({ codigo: "PETR4", extraProibido: true }),
    });
    expect(invalido.status).toBe(400);

    // 3. Criar ativo PETR4
    const criarPetr = await fetch(`${baseUrl}/api/investimentos/ativos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({
        codigo: "petr4",
        nome: "Petrobras PN",
        classe: "acao",
        indexador: "RV",
        liquidezDias: 2,
        precoAtualCentavos: 3800,
      }),
    });
    expect(criarPetr.status).toBe(201);
    const petr = (await criarPetr.json()) as { id: number; codigo: string; precoAtualCentavos: number };
    expect(petr.codigo).toBe("PETR4");
    expect(petr.precoAtualCentavos).toBe(3800);

    // 4. Duplicado -> 409
    const duplicado = await fetch(`${baseUrl}/api/investimentos/ativos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({
        codigo: "PETR4",
        nome: "Petrobras Duplicada",
        classe: "acao",
        indexador: "RV",
      }),
    });
    expect(duplicado.status).toBe(409);

    // 5. Listar e atualizar ativo
    const listaAtivos = await fetch(`${baseUrl}/api/investimentos/ativos`, {
      headers: { Cookie: cookieSessao },
    }).then((r) => r.json() as Promise<{ itens: Array<{ id: number }>; total: number }>);
    expect(listaAtivos.total).toBe(1);

    const atualizarPetr = await fetch(`${baseUrl}/api/investimentos/ativos/${petr.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({
        codigo: "PETR4",
        nome: "Petrobras PN Atualizada",
        classe: "acao",
        indexador: "RV",
        taxaContratadaBps: 0,
        liquidezDias: 2,
        cobertoFgc: false,
        moeda: "BRL",
        precoAtualCentavos: 4000,
      }),
    });
    expect(atualizarPetr.status).toBe(200);

    // 6. Registrar operação de compra (100 cotas = 100_000_000 micro) a R$ 35,00
    const criarOp = await fetch(`${baseUrl}/api/investimentos/operacoes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({
        ativoId: petr.id,
        tipo: "compra",
        data: "2026-01-15",
        quantidadeMicro: 100_000_000,
        precoUnitarioCentavos: 3500,
        taxasCentavos: 0,
      }),
    });
    expect(criarOp.status).toBe(201);
    const op = (await criarOp.json()) as { id: number; valorTotalCentavos: number; codigoAtivo: string };
    expect(op.valorTotalCentavos).toBe(350_000);
    expect(op.codigoAtivo).toBe("PETR4");

    // 7. Listar operações com filtro
    const ops = await fetch(
      `${baseUrl}/api/investimentos/operacoes?ativoId=${petr.id}&tipo=compra`,
      { headers: { Cookie: cookieSessao } },
    ).then((r) => r.json() as Promise<{ total: number; itens: Array<{ id: number }> }>);
    expect(ops.total).toBe(1);

    // 8. Resumo da carteira
    const carteira = await fetch(`${baseUrl}/api/investimentos/carteira`, {
      headers: { Cookie: cookieSessao },
    }).then(
      (r) =>
        r.json() as Promise<{
          valorTotalInvestidoCents: number;
          valorTotalMercadoCents: number;
          rentabilidadeTotalCents: number;
          posicoes: Array<{ codigo: string; pesoPct: number }>;
        }>,
    );
    expect(carteira.valorTotalInvestidoCents).toBe(350_000);
    expect(carteira.valorTotalMercadoCents).toBe(400_000);
    expect(carteira.rentabilidadeTotalCents).toBe(50_000);
    expect(carteira.posicoes[0]?.codigo).toBe("PETR4");

    // 9. Relatório de risco
    const riscoRes = await fetch(`${baseUrl}/api/investimentos/risco?janela=12m`, {
      headers: { Cookie: cookieSessao },
    });
    expect(riscoRes.status).toBe(200);
    const risco = (await riscoRes.json()) as {
      janela: string;
      valorTotalCarteiraCents: number;
      indiceConcentracaoHhi: number;
    };
    expect(risco.janela).toBe("12m");
    expect(risco.valorTotalCarteiraCents).toBe(400_000);
    expect(risco.indiceConcentracaoHhi).toBe(10_000);

    // 10. Excluir operação e ativo
    const delOp = await fetch(`${baseUrl}/api/investimentos/operacoes/${op.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieSessao },
    });
    expect(delOp.status).toBe(204);

    const delAtivo = await fetch(`${baseUrl}/api/investimentos/ativos/${petr.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieSessao },
    });
    expect(delAtivo.status).toBe(204);
  });

  it("sincronizarDadosMercado com ProvedorDadosMercado stubado persiste séries e atualiza cotação", async () => {
    const conexao = Conexao.abrir(databaseUrl);
    try {
      const carteiraRepo = new CarteiraRepositorioPostgres(conexao);
      const seriesRepo = new SerieMercadoRepositorioPostgres(conexao);
      const relogio: Clock = {
        agora: () => "2026-06-15T12:00:00.000Z",
        hoje: () => "2026-06-15",
      };

      const provedorStub: ProvedorDadosMercado = {
        async coletarDados() {
          return {
            seriesMacro: {
              cdi: [{ data: "2026-06-12", valorNum: 0.055 }],
              selic: [{ data: "2026-06-12", valorNum: 0.055 }],
              ipca: [{ data: "2026-05-01", valorNum: 0.42 }],
              ibov: [{ data: "2026-06-12", valorNum: 128500 }],
              usdBrl: [{ data: "2026-06-12", valorNum: 5.42 }],
            },
            cotacoesAtivos: [
              {
                codigo: "VALE3",
                precoCentavos: 6250,
                cotacaoAtualizadaEm: "2026-06-15T11:50:00.000Z",
                historico: [{ data: "2026-06-12", valorNum: 62.5 }],
              },
            ],
            avisos: ["Aviso de teste"],
          };
        },
      };

      const casos = new InvestimentosCasos(carteiraRepo, seriesRepo, provedorStub, relogio);
      const ator = { usuarioId: 1 };

      await casos.criarAtivo(ator, {
        codigo: "VALE3",
        nome: "Vale ON",
        classe: "acao",
        indexador: "RV",
      });

      const resultado = await casos.sincronizarDadosMercado(ator);
      expect(resultado.ativosAtualizados).toBe(1);
      expect(resultado.seriesAtualizadas).toContain("CDI");
      expect(resultado.seriesAtualizadas).toContain("IBOV");
      expect(resultado.seriesAtualizadas).toContain("VALE3");
      expect(resultado.avisos).toEqual(["Aviso de teste"]);

      const vale = await carteiraRepo.buscarAtivoPorCodigo(1, "VALE3");
      expect(vale?.precoAtualCentavos).toBe(6250);

      const serieCdi = await seriesRepo.buscarSerie("CDI", "2026-06-01", "2026-06-30");
      expect(serieCdi).toEqual([{ data: "2026-06-12", valorNum: 0.055 }]);
    } finally {
      await conexao.fechar();
    }
  });

  it("parsers BCB SGS, Olinda PTAX/Focus, Tesouro Direto CSV e Yahoo Finance v8", () => {
    expect(
      parsearSerieBcbSgs([
        { data: "12/06/2026", valor: "0.055131" },
        { data: "11/06/2026", valor: "0,055131" },
      ]),
    ).toEqual([
      { data: "2026-06-11", valorNum: 0.055131 },
      { data: "2026-06-12", valorNum: 0.055131 },
    ]);

    expect(
      parsearOlindaPtax({
        value: [
          {
            cotacaoCompra: 5.4,
            cotacaoVenda: 5.42,
            dataHoraCotacao: "2026-06-12 13:05:00.000",
          },
        ],
      }),
    ).toEqual([{ data: "2026-06-12", valorNum: 5.42 }]);

    expect(
      parsearOlindaFocus({
        value: [
          { Indicador: "Selic", Mediana: 14.75 },
          { Indicador: "IPCA", Mediana: 4.5 },
        ],
      }),
    ).toEqual({ selic: 14.75, ipca: 4.5 });

    const csvTesouro = [
      "Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha",
      "Tesouro Selic;01/03/2029;12/06/2026;0,10;0,11;15.123,45;15.120,00;15.121,50",
    ].join("\n");
    const mapaTesouro = parsearCsvTesouroDireto(csvTesouro);
    expect(mapaTesouro.get("TESOURO SELIC 2029")?.precoCentavos).toBe(1_512_150);

    const yahoo = parsearYahooChart({
      chart: {
        result: [
          {
            meta: { regularMarketPrice: 38.45, regularMarketTime: 1781276400 },
            timestamp: [1781190000, 1781276400],
            indicators: { quote: [{ close: [38.1, 38.45] }] },
          },
        ],
      },
    });
    expect(yahoo.precoCentavos).toBe(3845);
    expect(yahoo.historico).toHaveLength(2);
    expect(resolverSimboloYahoo("PETR4", "acao")).toBe("PETR4.SA");
    expect(resolverSimboloYahoo("BTC", "cripto")).toBe("BTC-BRL");
    expect(resolverSimboloYahoo("IBOV", "IBOV")).toBe("^BVSP");
  });

  it("CircuitBreaker abre após falhas consecutivas e ProvedorMercadoCompostoAdapter degrada graciosamente", async () => {
    const breaker = new CircuitBreaker({ limiteFalhas: 2, tempoAbertoMs: 60_000 });
    const fetchFalhando = vi.fn().mockRejectedValue(new Error("timeout simulado"));
    vi.stubGlobal("fetch", fetchFalhando);

    const bcb = new BcbSgsOlindaAdapter(breaker, new CircuitBreaker());
    await expect(bcb.buscarCdi("2026-06-01", "2026-06-15")).rejects.toThrow("timeout simulado");
    await expect(bcb.buscarCdi("2026-06-01", "2026-06-15")).rejects.toThrow("timeout simulado");
    expect(breaker.getEstado()).toBe("aberto");
    await expect(bcb.buscarCdi("2026-06-01", "2026-06-15")).rejects.toThrow(
      ServicoIndisponivelError,
    );

    const composto = new ProvedorMercadoCompostoAdapter({ bcb });
    const coleta = await composto.coletarDados({
      ativos: [{ codigo: "ITUB4", classe: "acao", moeda: "BRL" }],
      dataInicio: "2026-06-01",
      dataFim: "2026-06-15",
    });
    expect(coleta.seriesMacro.cdi).toEqual([]);
    expect(coleta.avisos.length).toBeGreaterThan(0);
  });
});
