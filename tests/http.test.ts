/**
 * Testes HTTP de integração — borda NestJS + SessaoGuard + FiltroDeExcecoes +
 * headers de segurança + rate limiting + IDOR cross-owner + PUT duplicado.
 */
import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../dist/src/infrastructure/app.module.js";
import { configurarApp } from "../dist/src/infrastructure/app.config.js";
import { Conexao } from "../src/adapters/persistence/conexao";
import { executarMigracao } from "../src/infrastructure/runner-migracao";
import { criarSchemaTeste } from "./helpers/pg-test";

describe("borda HTTP — segurança, validação, conflitos e IDOR", () => {
  let limparSchema: () => Promise<void>;
  let databaseUrl: string;
  let app: INestApplication;
  let baseUrl: string;
  let cookieSessao = "";

  beforeAll(async () => {
    const schema = await criarSchemaTeste("http");
    limparSchema = schema.limpar;
    databaseUrl = schema.databaseUrl;

    await executarMigracao({
      databaseUrl,
      raizRepo: process.cwd(),
      log: () => {},
    });

    process.env.DATABASE_URL = databaseUrl;
    process.env.COOKIE_SECURE = "false";

    app = await NestFactory.create(AppModule, { logger: false });
    configurarApp(app, { maxTentativasAuth: 5 });
    await app.listen(0, "127.0.0.1");
    const addr = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await app.close();
    await limparSchema();
  });

  it("aplica headers de segurança e oculta X-Powered-By", async () => {
    const res = await fetch(`${baseUrl}/api/auth/status`);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-powered-by")).toBeNull();
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("bloqueia rotas protegidas e não vaza prefixo /api/docs-fake", async () => {
    const semSessao = await fetch(`${baseUrl}/api/contas`);
    expect(semSessao.status).toBe(401);
    expect(semSessao.headers.get("content-type")).toContain("application/problem+json");

    const docs = await fetch(`${baseUrl}/api/docs`);
    expect(docs.status).toBe(200);

    const docsFake = await fetch(`${baseUrl}/api/docs-fake`);
    expect(docsFake.status).toBe(404);
  });

  it("primeiro-acesso rejeita senha só de espaços e emite cookie HttpOnly", async () => {
    const invalida = await fetch(`${baseUrl}/api/auth/primeiro-acesso`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ senha: "        " }),
    });
    expect(invalida.status).toBe(400);

    const ok = await fetch(`${baseUrl}/api/auth/primeiro-acesso`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ senha: "senha-segura-123" }),
    });
    expect(ok.status).toBe(200);
    const setCookie = ok.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    cookieSessao = setCookie.split(";")[0] ?? "";
    expect(cookieSessao).toMatch(/^sessao=/);
  });

  it("PUT com nome duplicado em conta/categoria retorna 409 registro-duplicado (nunca 500)", async () => {
    const c1 = await fetch(`${baseUrl}/api/contas`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({ nome: "Conta A", tipo: "corrente", saldoInicialCents: 0 }),
    }).then((r) => r.json() as Promise<{ id: number }>);

    const c2 = await fetch(`${baseUrl}/api/contas`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({ nome: "Conta B", tipo: "poupanca", saldoInicialCents: 0 }),
    }).then((r) => r.json() as Promise<{ id: number }>);

    const putDupConta = await fetch(`${baseUrl}/api/contas/${c2.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({ nome: "Conta A", tipo: "poupanca", saldoInicialCents: 0 }),
    });
    expect(putDupConta.status).toBe(409);
    const corpoConta = (await putDupConta.json()) as { code?: string };
    expect(corpoConta.code).toBe("registro-duplicado");

    const cat1 = await fetch(`${baseUrl}/api/categorias`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({ nome: "Cat Extra" }),
    }).then((r) => r.json() as Promise<{ id: number }>);

    const putDupCat = await fetch(`${baseUrl}/api/categorias/${cat1.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({ nome: "Outros" }),
    });
    expect(putDupCat.status).toBe(409);
    const corpoCat = (await putDupCat.json()) as { code?: string };
    expect(corpoCat.code).toBe("registro-duplicado");
    expect(c1.id).toBeGreaterThan(0);
  });

  it("bloqueia IDOR cross-owner ao referenciar conta de outro usuário em lançamento", async () => {
    const conn = Conexao.abrir(databaseUrl);
    let contaAlheiaId = 0;
    try {
      const agora = new Date().toISOString();
      const u2 = await conn.query<{ id: number }>(
        "INSERT INTO usuario (nome, senha_hash, criado_em, atualizado_em) VALUES ($1, $2, $3, $4) RETURNING id",
        ["Outro", "hash", agora, agora],
      );
      const cOutro = await conn.query<{ id: number }>(
        "INSERT INTO conta (usuario_id, nome, tipo, saldo_inicial_centavos, criado_em, atualizado_em) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        [Number(u2.rows[0]!.id), "Conta Alheia", "corrente", 0, agora, agora],
      );
      contaAlheiaId = Number(cOutro.rows[0]!.id);
    } finally {
      await conn.fechar();
    }

    const res = await fetch(`${baseUrl}/api/lancamentos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({
        tipo: "saida",
        descricao: "Tentativa IDOR",
        valorCents: 1000,
        data: "2026-10-10",
        contaId: contaAlheiaId,
        categoriaId: 1,
      }),
    });
    expect(res.status).toBe(404);
  });

  it("POST e PUT /api/lancamentos aceitam dataVencimento distinta de data e fazem fallback quando omitida", async () => {
    const contasRes = await fetch(`${baseUrl}/api/contas`, {
      headers: { Cookie: cookieSessao },
    }).then((r) => r.json() as Promise<{ itens: Array<{ id: number }> }>);
    const contaId = contasRes.itens[0]!.id;

    const criadoComVenc = await fetch(`${baseUrl}/api/lancamentos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({
        tipo: "saida",
        descricao: "Aluguel HTTP",
        valorCents: 150000,
        data: "2026-10-01",
        dataVencimento: "2026-10-10",
        contaId,
        categoriaId: 1,
      }),
    });
    expect(criadoComVenc.status).toBe(201);
    const corpoCriado = (await criadoComVenc.json()) as {
      id: number;
      data: string;
      dataVencimento: string;
    };
    expect(corpoCriado.data).toBe("2026-10-01");
    expect(corpoCriado.dataVencimento).toBe("2026-10-10");

    const editado = await fetch(`${baseUrl}/api/lancamentos/${corpoCriado.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({
        tipo: "saida",
        descricao: "Aluguel HTTP editado",
        valorCents: 150000,
        data: "2026-10-01",
        dataVencimento: "2026-10-15",
        contaId,
        categoriaId: 1,
      }),
    });
    expect(editado.status).toBe(200);
    const corpoEditado = (await editado.json()) as { data: string; dataVencimento: string };
    expect(corpoEditado.data).toBe("2026-10-01");
    expect(corpoEditado.dataVencimento).toBe("2026-10-15");

    const semVenc = await fetch(`${baseUrl}/api/lancamentos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieSessao },
      body: JSON.stringify({
        tipo: "saida",
        descricao: "Sem vencimento explícito",
        valorCents: 2500,
        data: "2026-10-03",
        contaId,
        categoriaId: 1,
      }),
    });
    expect(semVenc.status).toBe(201);
    const corpoFallback = (await semVenc.json()) as { data: string; dataVencimento: string };
    expect(corpoFallback.data).toBe("2026-10-03");
    expect(corpoFallback.dataVencimento).toBe("2026-10-03");
  });

  it("aplica rate limit (429 RFC 9457) após exceder tentativas em /auth/login", async () => {
    let ultimoStatus = 0;
    let ultimoRes: Response | null = null;
    for (let i = 0; i < 6; i += 1) {
      ultimoRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario: "Usuário", senha: "errada" }),
      });
      ultimoStatus = ultimoRes.status;
    }
    expect(ultimoStatus).toBe(429);
    expect(ultimoRes?.headers.get("retry-after")).toBeTruthy();
    expect(ultimoRes?.headers.get("content-type")).toContain("application/problem+json");
  });
});
