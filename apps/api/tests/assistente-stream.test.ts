/**
 * Testes HTTP do chat com IA — streaming NDJSON, contexto validado,
 * título automático e confirmação HITL com payload editado.
 */
import "reflect-metadata";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../dist/infrastructure/app.module.js";
import { configurarApp } from "../dist/infrastructure/app.config.js";
import { Conexao } from "../src/adapters/persistence/conexao.js";
import { calcularHashPayload } from "../src/application/index.js";
import { executarMigracao } from "../src/infrastructure/runner-migracao.js";
import { criarSchemaTeste } from "./helpers/pg-test.js";

interface RespostaMockLLM {
  content?: string;
  toolCalls?: Array<{ id: string; name: string; args: string }>;
}

describe("Assistente — stream NDJSON, contexto, título e HITL editável", () => {
  let limparSchema: () => Promise<void>;
  let databaseUrl = "";
  let app: INestApplication;
  let baseUrl: string;
  let cookieSessao = "";
  let fecharMock: () => Promise<void>;
  let filaRespostas: RespostaMockLLM[] = [];
  let consoleInfoSpy: ReturnType<typeof vi.spyOn>;
  let usuarioId = 0;
  let contaId = 0;
  let categoriaId = 0;

  const agendar = (...respostas: RespostaMockLLM[]) => {
    filaRespostas.push(...respostas);
  };

  const headersAuth = (comJson = true): Record<string, string> => ({
    ...(comJson ? { "Content-Type": "application/json" } : {}),
    Cookie: cookieSessao,
    Origin: baseUrl,
  });

  const post = (caminho: string, body: unknown, comJson = true) =>
    fetch(`${baseUrl}${caminho}`, {
      method: "POST",
      headers: headersAuth(comJson),
      ...(comJson ? { body: JSON.stringify(body) } : {}),
    });

  const lerNdjson = (texto: string): Array<Record<string, unknown>> =>
    texto
      .split("\n")
      .map((linha) => linha.trim())
      .filter((linha) => linha.length > 0)
      .map((linha) => JSON.parse(linha) as Record<string, unknown>);

  const criarPropostaPendente = async (opcoes: {
    acao: "criar_lancamento" | "pagar_lancamento" | "pagar_fatura";
    payload: Record<string, unknown>;
    expiraEm?: string;
    resumoLegivel?: string;
  }): Promise<number> => {
    const conn = Conexao.abrir(databaseUrl);
    try {
      const agora = new Date().toISOString();
      const res = await conn.query<{ id: number }>(
        `INSERT INTO ia_proposta_hitl
           (conversa_id, usuario_id, acao, payload_snapshot, payload_hash,
            resumo_legivel, destaque_atencao, status, chave_idempotencia,
            expira_em, executada_em, criado_em)
         VALUES (NULL, $1, $2, $3::jsonb, $4, $5, FALSE, 'pendente', $6, $7, NULL, $8)
         RETURNING id`,
        [
          usuarioId,
          opcoes.acao,
          JSON.stringify(opcoes.payload),
          calcularHashPayload(opcoes.payload),
          opcoes.resumoLegivel ?? `Proposta ${opcoes.acao}`,
          randomUUID(),
          opcoes.expiraEm ?? new Date(Date.now() + 10 * 60_000).toISOString(),
          agora,
        ],
      );
      return Number(res.rows[0]!.id);
    } finally {
      await conn.fechar();
    }
  };

  const buscarPropostaDb = async (id: number) => {
    const conn = Conexao.abrir(databaseUrl);
    try {
      const res = await conn.query<{
        status: string;
        payload_snapshot: Record<string, unknown>;
        payload_hash: string;
        resumo_legivel: string;
      }>(
        `SELECT status, payload_snapshot, payload_hash, resumo_legivel
           FROM ia_proposta_hitl WHERE id = $1`,
        [id],
      );
      return res.rows[0]!;
    } finally {
      await conn.fechar();
    }
  };

  const listarAuditoriaDb = async (propostaId: number) => {
    const conn = Conexao.abrir(databaseUrl);
    try {
      const res = await conn.query<{
        tipo_evento: string;
        resumo_payload: Record<string, unknown>;
        resultado: string;
      }>(
        `SELECT tipo_evento, resumo_payload, resultado
           FROM ia_auditoria WHERE proposta_id = $1 ORDER BY id ASC`,
        [propostaId],
      );
      return res.rows;
    } finally {
      await conn.fechar();
    }
  };

  const criarLancamentoPendente = async (descricao: string): Promise<number> => {
    const res = await post("/api/lancamentos", {
      tipo: "saida",
      descricao,
      valorCents: 1200,
      data: "2026-12-10",
      contaId,
      categoriaId,
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: number }).id;
  };

  const confirmar = (propostaId: number, payload?: Record<string, unknown>) =>
    post(
      `/api/assistente/propostas/${propostaId}/confirmar`,
      payload === undefined ? {} : { payload },
    );

  beforeAll(async () => {
    const schema = await criarSchemaTeste("assistente_stream");
    limparSchema = schema.limpar;

    const servidorMock = createServer((req, res) => {
      req.resume();
      req.on("end", () => {
        const resposta = filaRespostas.shift() ?? { content: "Tudo certo." };
        const mensagem: Record<string, unknown> = {
          content: resposta.content ?? null,
        };
        if (resposta.toolCalls && resposta.toolCalls.length > 0) {
          mensagem.tool_calls = resposta.toolCalls.map((tc) => ({
            id: tc.id,
            type: "function",
            function: { name: tc.name, arguments: tc.args },
          }));
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            model: "mock-model",
            choices: [{ message: mensagem }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => servidorMock.listen(0, "127.0.0.1", resolve));
    const portaMock = (servidorMock.address() as AddressInfo).port;
    fecharMock = () =>
      new Promise<void>((resolve, reject) =>
        servidorMock.close((erro) => (erro ? reject(erro) : resolve())),
      );

    process.env.DATABASE_URL = schema.databaseUrl;
    process.env.COOKIE_SECURE = "false";
    process.env.AI_ENABLED = "true";
    process.env.AI_PROVIDER = "custom";
    process.env.AI_PROVIDER_BASE_URL = `http://127.0.0.1:${portaMock}/v1`;
    process.env.AI_MODEL = "mock-model";
    process.env.AI_PROVIDER_API_KEY = "test-key";
    process.env.AI_MONTHLY_BUDGET_CENTS = "1000000";

    consoleInfoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    await executarMigracao({ databaseUrl: schema.databaseUrl, log: () => {} });

    databaseUrl = schema.databaseUrl;

    app = await NestFactory.create(AppModule, { logger: false });
    configurarApp(app, { maxTentativasAuth: 5 });
    await app.listen(0, "127.0.0.1");
    const addr = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const primeiro = await fetch(`${baseUrl}/api/auth/primeiro-acesso`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ senha: "senha-segura-123" }),
    });
    expect(primeiro.status).toBe(200);
    cookieSessao = (primeiro.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    const conn = Conexao.abrir(databaseUrl);
    try {
      const usuario = await conn.query<{ id: number }>("SELECT id FROM usuario LIMIT 1");
      usuarioId = Number(usuario.rows[0]!.id);
    } finally {
      await conn.fechar();
    }

    const conta = await fetch(`${baseUrl}/api/contas`, {
      method: "POST",
      headers: headersAuth(),
      body: JSON.stringify({ nome: "Conta IA", tipo: "corrente", saldoInicialCents: 0 }),
    });
    expect(conta.status).toBe(201);
    contaId = ((await conta.json()) as { id: number }).id;

    const categoria = await fetch(`${baseUrl}/api/categorias`, {
      method: "POST",
      headers: headersAuth(),
      body: JSON.stringify({ nome: "Categoria IA" }),
    });
    expect(categoria.status).toBe(201);
    categoriaId = ((await categoria.json()) as { id: number }).id;
  }, 60_000);

  afterAll(async () => {
    consoleInfoSpy?.mockRestore();
    await app?.close();
    await fecharMock?.();
    await limparSchema?.();
    delete process.env.AI_ENABLED;
    delete process.env.AI_PROVIDER;
    delete process.env.AI_PROVIDER_BASE_URL;
    delete process.env.AI_MODEL;
    delete process.env.AI_PROVIDER_API_KEY;
    delete process.env.AI_MONTHLY_BUDGET_CENTS;
  });

  it("emite progresso + final em NDJSON, gera título automático e confirma payload editado/inválido/sem body", async () => {
    const conversaRes = await post("/api/assistente/conversas", {});
    expect(conversaRes.status).toBe(201);
    const conversa = (await conversaRes.json()) as { id: number; titulo: string | null };
    expect(conversa.titulo).toBeNull();

    const payloadOriginal = {
      tipo: "saida",
      descricao: "Mercado",
      valorCents: 1000,
      data: "2026-12-10",
      contaId,
      categoriaId,
      contaDestinoId: null,
    };
    agendar(
      {
        toolCalls: [
          {
            id: "call_1",
            name: "criar_lancamento",
            args: JSON.stringify(payloadOriginal),
          },
        ],
      },
      { content: "Preparei a **proposta** para sua confirmação." },
    );

    const streamRes = await post(
      `/api/assistente/conversas/${conversa.id}/mensagens/stream`,
      {
        conteudo: "Gastei 10 reais no mercado",
        contexto: { rota: "/lancamentos", competencia: "2026-12", contaId },
      },
    );
    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get("content-type")).toContain("application/x-ndjson");
    expect(streamRes.headers.get("cache-control")).toBe("no-cache");
    expect(streamRes.headers.get("x-accel-buffering")).toBe("no");

    const linhas = lerNdjson(await streamRes.text());
    const progressos = linhas.filter((e) => e.tipo === "progresso");
    expect(progressos.some((e) => e.etapa === "consultando_dados")).toBe(true);
    expect(
      progressos.some(
        (e) => e.etapa === "executando_ferramenta" && e.detalhe === "criar_lancamento",
      ),
    ).toBe(true);
    expect(progressos.some((e) => e.etapa === "montando_resposta")).toBe(true);

    const final = linhas.at(-1) as {
      tipo: string;
      turno: {
        conversa: { id: number; titulo: string | null };
        mensagemAssistente: { conteudo: string };
        propostas: Array<{ id: number; payloadSnapshot: Record<string, unknown> }>;
      };
    };
    expect(final.tipo).toBe("final");
    expect(final.turno.conversa.titulo).toBe("Gastei 10 reais no mercado");
    expect(final.turno.mensagemAssistente.conteudo).toContain("**proposta**");
    expect(final.turno.propostas).toHaveLength(1);

    const propostaId = final.turno.propostas[0]!.id;
    expect(final.turno.propostas[0]!.payloadSnapshot).toEqual(payloadOriginal);

    // Payload inválido (campo extra) -> 422 problem+json, sem executar
    const invalidoRes = await post(`/api/assistente/propostas/${propostaId}/confirmar`, {
      payload: { ...payloadOriginal, usuarioId: 999 },
    });
    expect(invalidoRes.status).toBe(422);
    expect(invalidoRes.headers.get("content-type")).toContain("application/problem+json");
    const invalidoBody = (await invalidoRes.json()) as { detail?: string };
    expect(invalidoBody.detail).toContain("inválido");

    // Payload editado válido -> executa exatamente o novo payload e atualiza snapshot/hash/resumo
    const payloadEditado = {
      ...payloadOriginal,
      descricao: "Mercado editado",
      valorCents: 2500,
      data: "2026-12-11",
    };
    const confirmadoRes = await post(
      `/api/assistente/propostas/${propostaId}/confirmar`,
      { payload: payloadEditado },
    );
    expect(confirmadoRes.status).toBe(200);
    const confirmado = (await confirmadoRes.json()) as {
      proposta: {
        status: string;
        payloadSnapshot: Record<string, unknown>;
        payloadHash: string;
        resumoLegivel: string;
      };
      resultado: { lancamento: { id: number; descricao: string; valorCents: number } };
    };
    expect(confirmado.proposta.status).toBe("confirmada");
    expect(confirmado.proposta.payloadSnapshot).toEqual(payloadEditado);
    expect(confirmado.proposta.payloadHash).toMatch(/^[a-f0-9]{64}$/);
    expect(confirmado.proposta.resumoLegivel).toContain("Mercado editado");
    expect(confirmado.resultado.lancamento.descricao).toBe("Mercado editado");
    expect(confirmado.resultado.lancamento.valorCents).toBe(2500);

    // Confirmação sem body (compatibilidade) preserva payload original
    const lancamentoId = confirmado.resultado.lancamento.id;
    const payloadPagar = { lancamentoId };
    agendar(
      {
        toolCalls: [
          {
            id: "call_2",
            name: "pagar_lancamento",
            args: JSON.stringify(payloadPagar),
          },
        ],
      },
      { content: "Proposta de pagamento criada." },
    );
    const stream2 = await post(
      `/api/assistente/conversas/${conversa.id}/mensagens/stream`,
      { conteudo: "Pague o lançamento" },
    );
    expect(stream2.status).toBe(200);
    const linhas2 = lerNdjson(await stream2.text());
    const final2 = linhas2.at(-1) as {
      tipo: string;
      turno: { propostas: Array<{ id: number }> };
    };
    expect(final2.tipo).toBe("final");
    const propostaPagarId = final2.turno.propostas[0]!.id;

    const semBodyRes = await post(
      `/api/assistente/propostas/${propostaPagarId}/confirmar`,
      undefined,
      false,
    );
    expect(semBodyRes.status).toBe(200);
    const semBody = (await semBodyRes.json()) as {
      proposta: { payloadSnapshot: Record<string, unknown> };
    };
    expect(semBody.proposta.payloadSnapshot).toEqual(payloadPagar);
  }, 60_000);

  it("rejeita contexto com campo extra antes do stream e emite evento de erro sanitizado em falha de negócio", async () => {
    const conversaRes = await post("/api/assistente/conversas", {});
    const conversa = (await conversaRes.json()) as { id: number };

    const invalida = await post(
      `/api/assistente/conversas/${conversa.id}/mensagens/stream`,
      {
        conteudo: "Oi",
        contexto: { rota: "/contas", campoExtra: true },
      },
    );
    expect(invalida.status).toBe(400);
    expect(invalida.headers.get("content-type")).toContain("application/problem+json");
    const problema = (await invalida.json()) as {
      errors?: Array<{ field: string; message: string }>;
    };
    expect(problema.errors?.some((e) => e.field.startsWith("contexto"))).toBe(true);

    const erroStream = await post("/api/assistente/conversas/999999/mensagens/stream", {
      conteudo: "Oi",
    });
    expect(erroStream.status).toBe(200);
    expect(erroStream.headers.get("content-type")).toContain("application/x-ndjson");
    const linhas = lerNdjson(await erroStream.text());
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      tipo: "erro",
      status: 404,
      detail: "Conversa não encontrado",
      code: null,
    });
    expect(JSON.stringify(linhas[0])).not.toContain("test-key");
  });

  it("honra pagoEm editado no pagar_lancamento via HTTP, persiste/resume/audita e rejeita data inválida", async () => {
    const lancamentoId = await criarLancamentoPendente("Pagar com pagoEm editado");
    const propostaId = await criarPropostaPendente({
      acao: "pagar_lancamento",
      payload: { lancamentoId },
    });

    const confirmadoRes = await confirmar(propostaId, {
      lancamentoId,
      pagoEm: "2026-12-15",
    });
    expect(confirmadoRes.status).toBe(200);
    const confirmado = (await confirmadoRes.json()) as {
      proposta: { status: string; resumoLegivel: string; payloadSnapshot: Record<string, unknown> };
      resultado: { lancamento: { id: number; status: string; pagoEm: string | null } };
    };
    expect(confirmado.proposta.status).toBe("confirmada");
    expect(confirmado.proposta.payloadSnapshot).toEqual({ lancamentoId, pagoEm: "2026-12-15" });
    expect(confirmado.proposta.resumoLegivel).toContain("em 2026-12-15");
    expect(confirmado.resultado.lancamento.status).toBe("pago");
    expect(confirmado.resultado.lancamento.pagoEm).toBe("2026-12-15T12:00:00.000Z");

    const conn = Conexao.abrir(databaseUrl);
    try {
      const row = await conn.query<{ pago_em: string | null }>(
        "SELECT pago_em FROM lancamento WHERE id = $1",
        [lancamentoId],
      );
      expect(row.rows[0]?.pago_em).toBe("2026-12-15T12:00:00.000Z");
    } finally {
      await conn.fechar();
    }
    const auditoria = await listarAuditoriaDb(propostaId);
    const execucao = auditoria.find((a) => a.tipo_evento === "execucao");
    expect(execucao?.resumo_payload).toMatchObject({
      payload: { lancamentoId, pagoEm: "2026-12-15" },
      pagoEm: "2026-12-15T12:00:00.000Z",
    });
    expect(typeof execucao?.resumo_payload.payloadHashAnterior).toBe("string");

    // Data inválida é rejeitada sem alterar proposta nem lançamento
    const lancamentoInvalidoId = await criarLancamentoPendente("Pagar com data inválida");
    const propostaInvalidaId = await criarPropostaPendente({
      acao: "pagar_lancamento",
      payload: { lancamentoId: lancamentoInvalidoId },
    });
    const invalidoRes = await confirmar(propostaInvalidaId, {
      lancamentoId: lancamentoInvalidoId,
      pagoEm: "2026-02-30",
    });
    expect(invalidoRes.status).toBe(422);
    expect(invalidoRes.headers.get("content-type")).toContain("application/problem+json");
    const invalidaDb = await buscarPropostaDb(propostaInvalidaId);
    expect(invalidaDb.status).toBe("pendente");
    expect(invalidaDb.payload_snapshot).toEqual({ lancamentoId: lancamentoInvalidoId });
    const conn2 = Conexao.abrir(databaseUrl);
    try {
      const row = await conn2.query<{ pago_em: string | null }>(
        "SELECT pago_em FROM lancamento WHERE id = $1",
        [lancamentoInvalidoId],
      );
      expect(row.rows[0]?.pago_em).toBeNull();
    } finally {
      await conn2.fechar();
    }

    // POST /api/lancamentos/:id/pagar aceita pagoEm opcional e mantém compatibilidade sem body
    const lancamentoBodyId = await criarLancamentoPendente("Pagar via endpoint com data");
    const pagarBody = await post(`/api/lancamentos/${lancamentoBodyId}/pagar`, {
      pagoEm: "2026-11-20",
    });
    expect(pagarBody.status).toBe(200);
    expect(((await pagarBody.json()) as { pagoEm: string }).pagoEm).toBe(
      "2026-11-20T12:00:00.000Z",
    );

    const lancamentoSemBodyId = await criarLancamentoPendente("Pagar via endpoint sem body");
    const pagarSemBody = await fetch(`${baseUrl}/api/lancamentos/${lancamentoSemBodyId}/pagar`, {
      method: "POST",
      headers: { Cookie: cookieSessao },
    });
    expect(pagarSemBody.status).toBe(200);
    expect(((await pagarSemBody.json()) as { pagoEm: string | null }).pagoEm).not.toBeNull();

    const lancamentoDataInvalidaId = await criarLancamentoPendente("Pagar endpoint data inválida");
    const pagarInvalido = await post(`/api/lancamentos/${lancamentoDataInvalidaId}/pagar`, {
      pagoEm: "2026-13-01",
    });
    expect(pagarInvalido.status).toBe(400);
    expect(pagarInvalido.headers.get("content-type")).toContain("application/problem+json");
  });

  it("rejeita IDOR no payload editado (conta/lançamento/cartão de outro usuário) com 404 e rollback da proposta", async () => {
    const sufixo = randomUUID().slice(0, 8);
    const conn = Conexao.abrir(databaseUrl);
    let outraContaId = 0;
    let outroCartaoId = 0;
    let outroLancamentoId = 0;
    try {
      const agora = new Date().toISOString();
      const u2 = await conn.query<{ id: number }>(
        "INSERT INTO usuario (nome, senha_hash, criado_em, atualizado_em) VALUES ($1, $2, $3, $4) RETURNING id",
        [`Outro ${sufixo}`, "hash", agora, agora],
      );
      const outroUsuarioId = Number(u2.rows[0]!.id);
      const conta = await conn.query<{ id: number }>(
        `INSERT INTO conta (usuario_id, nome, tipo, saldo_inicial_centavos, criado_em, atualizado_em)
         VALUES ($1, $2, 'corrente', 0, $3, $4) RETURNING id`,
        [outroUsuarioId, `Conta Alheia ${sufixo}`, agora, agora],
      );
      outraContaId = Number(conta.rows[0]!.id);
      const categoria = await conn.query<{ id: number }>(
        `INSERT INTO categoria (usuario_id, nome, padrao, criado_em, atualizado_em)
         VALUES ($1, $2, 0, $3, $4) RETURNING id`,
        [outroUsuarioId, `Cat Alheia ${sufixo}`, agora, agora],
      );
      const outraCategoriaId = Number(categoria.rows[0]!.id);
      const cartao = await conn.query<{ id: number }>(
        `INSERT INTO cartao
           (usuario_id, conta_pagamento_id, nome, bandeira, ultimos_digitos, limite_centavos,
            dia_fechamento, criado_em, atualizado_em)
         VALUES ($1, $2, $3, 'Visa', '9999', 100000, 10, $4, $4) RETURNING id`,
        [outroUsuarioId, outraContaId, `Cartao Alheio ${sufixo}`, agora],
      );
      outroCartaoId = Number(cartao.rows[0]!.id);
      const lancamento = await conn.query<{ id: number }>(
        `INSERT INTO lancamento
           (usuario_id, conta_id, categoria_id, tipo, descricao, valor_centavos, data,
            criado_em, atualizado_em)
         VALUES ($1, $2, $3, 'saida', $4, 1000, '2026-12-10', $5, $5) RETURNING id`,
        [outroUsuarioId, outraContaId, outraCategoriaId, `Lanc Alheio ${sufixo}`, agora],
      );
      outroLancamentoId = Number(lancamento.rows[0]!.id);
    } finally {
      await conn.fechar();
    }

    // criar_lancamento: conta de outro usuário
    const payloadCriar = {
      contaId,
      categoriaId,
      tipo: "saida",
      descricao: `IDOR original ${sufixo}`,
      valorCents: 1500,
      data: "2026-12-10",
      contaDestinoId: null,
    };
    const propostaCriarId = await criarPropostaPendente({
      acao: "criar_lancamento",
      payload: payloadCriar,
    });
    const idorCriar = await confirmar(propostaCriarId, {
      ...payloadCriar,
      contaId: outraContaId,
      descricao: `IDOR editado ${sufixo}`,
    });
    expect(idorCriar.status).toBe(404);
    expect(idorCriar.headers.get("content-type")).toContain("application/problem+json");
    const dbCriar = await buscarPropostaDb(propostaCriarId);
    expect(dbCriar.status).toBe("pendente");
    expect(dbCriar.payload_snapshot).toEqual(payloadCriar);
    const connCheck = Conexao.abrir(databaseUrl);
    try {
      const criados = await connCheck.query<{ total: string | number }>(
        "SELECT COUNT(*)::int AS total FROM lancamento WHERE descricao = $1",
        [`IDOR editado ${sufixo}`],
      );
      expect(Number(criados.rows[0]?.total)).toBe(0);
    } finally {
      await connCheck.fechar();
    }

    // pagar_lancamento: lançamento de outro usuário
    const payloadPagar = { lancamentoId: 999_999 };
    const propostaPagarId = await criarPropostaPendente({
      acao: "pagar_lancamento",
      payload: payloadPagar,
    });
    const idorPagar = await confirmar(propostaPagarId, { lancamentoId: outroLancamentoId });
    expect(idorPagar.status).toBe(404);
    expect(idorPagar.headers.get("content-type")).toContain("application/problem+json");
    const dbPagar = await buscarPropostaDb(propostaPagarId);
    expect(dbPagar.status).toBe("pendente");
    expect(dbPagar.payload_snapshot).toEqual(payloadPagar);
    const connPagar = Conexao.abrir(databaseUrl);
    try {
      const alheio = await connPagar.query<{ pago_em: string | null }>(
        "SELECT pago_em FROM lancamento WHERE id = $1",
        [outroLancamentoId],
      );
      expect(alheio.rows[0]?.pago_em).toBeNull();
    } finally {
      await connPagar.fechar();
    }

    // pagar_fatura: cartão de outro usuário
    const payloadFatura = { cartaoId: 999_999, competencia: "2026-12" };
    const propostaFaturaId = await criarPropostaPendente({
      acao: "pagar_fatura",
      payload: payloadFatura,
    });
    const idorFatura = await confirmar(propostaFaturaId, {
      cartaoId: outroCartaoId,
      competencia: "2026-12",
    });
    expect(idorFatura.status).toBe(404);
    expect(idorFatura.headers.get("content-type")).toContain("application/problem+json");
    const dbFatura = await buscarPropostaDb(propostaFaturaId);
    expect(dbFatura.status).toBe("pendente");
    expect(dbFatura.payload_snapshot).toEqual(payloadFatura);
  });

  it("rejeita confirmação com edição de proposta expirada (TTL) com 410 e rollback coerente", async () => {
    const sufixo = randomUUID().slice(0, 8);
    const payloadOriginal = {
      contaId,
      categoriaId,
      tipo: "saida",
      descricao: `TTL original ${sufixo}`,
      valorCents: 800,
      data: "2026-12-10",
      contaDestinoId: null,
    };
    const propostaId = await criarPropostaPendente({
      acao: "criar_lancamento",
      payload: payloadOriginal,
      expiraEm: "2020-01-01T00:00:00.000Z",
    });

    const expiradaRes = await confirmar(propostaId, {
      ...payloadOriginal,
      descricao: `TTL editado ${sufixo}`,
    });
    expect(expiradaRes.status).toBe(410);
    expect(expiradaRes.headers.get("content-type")).toContain("application/problem+json");
    const problema = (await expiradaRes.json()) as { code?: string };
    expect(problema.code).toBe("proposta-expirada");

    const db = await buscarPropostaDb(propostaId);
    expect(db.status).toBe("expirada");
    expect(db.payload_snapshot).toEqual(payloadOriginal);
    const auditoria = await listarAuditoriaDb(propostaId);
    expect(auditoria.some((a) => a.tipo_evento === "expiracao")).toBe(true);

    const conn = Conexao.abrir(databaseUrl);
    try {
      const criados = await conn.query<{ total: string | number }>(
        "SELECT COUNT(*)::int AS total FROM lancamento WHERE descricao = $1",
        [`TTL editado ${sufixo}`],
      );
      expect(Number(criados.rows[0]?.total)).toBe(0);
    } finally {
      await conn.fechar();
    }
  });

  it("duas confirmações simultâneas executam a proposta apenas uma vez (idempotência/concorrência)", async () => {
    const sufixo = randomUUID().slice(0, 8);
    const payloadOriginal = {
      contaId,
      categoriaId,
      tipo: "saida",
      descricao: `Concorrencia ${sufixo}`,
      valorCents: 900,
      data: "2026-12-10",
      contaDestinoId: null,
    };
    const payloadEditado = { ...payloadOriginal, descricao: `Concorrencia editada ${sufixo}` };
    const propostaId = await criarPropostaPendente({
      acao: "criar_lancamento",
      payload: payloadOriginal,
    });

    const [r1, r2] = await Promise.all([
      confirmar(propostaId, payloadEditado),
      confirmar(propostaId, payloadEditado),
    ]);
    const status = [r1.status, r2.status].sort((a, b) => a - b);
    expect(status).toEqual([200, 409]);
    const conflict = r1.status === 409 ? r1 : r2;
    expect(conflict.headers.get("content-type")).toContain("application/problem+json");
    const conflitoBody = (await conflict.json()) as { code?: string };
    expect(conflitoBody.code).toBe("proposta-ja-processada");
    if (r1.status !== 409) await r1.text();
    if (r2.status !== 409) await r2.text();

    const conn = Conexao.abrir(databaseUrl);
    try {
      const criados = await conn.query<{ total: string | number }>(
        "SELECT COUNT(*)::int AS total FROM lancamento WHERE descricao = $1",
        [payloadEditado.descricao],
      );
      expect(Number(criados.rows[0]?.total)).toBe(1);
    } finally {
      await conn.fechar();
    }
    const audit = await listarAuditoriaDb(propostaId);
    expect(audit.filter((a) => a.tipo_evento === "execucao")).toHaveLength(1);
    expect((await buscarPropostaDb(propostaId)).status).toBe("confirmada");
  });

  it("executa pagar_fatura com payload editado via HTTP refletindo conta de pagamento e auditoria", async () => {
    const sufixo = randomUUID().slice(0, 8);
    const segundaContaRes = await post("/api/contas", {
      nome: `Conta Pagamento ${sufixo}`,
      tipo: "poupanca",
      saldoInicialCents: 50000,
    });
    expect(segundaContaRes.status).toBe(201);
    const segundaContaId = ((await segundaContaRes.json()) as { id: number }).id;

    const cartaoRes = await post("/api/cartoes", {
      nome: `Cartao HITL ${sufixo}`,
      bandeira: "Visa",
      ultimosDigitos: "4321",
      limiteCents: 200000,
      diaFechamento: 10,
      contaPagamentoId: contaId,
    });
    expect(cartaoRes.status).toBe(201);
    const cartaoId = ((await cartaoRes.json()) as { id: number }).id;

    const conn = Conexao.abrir(databaseUrl);
    let itemId = 0;
    try {
      const agora = new Date().toISOString();
      const item = await conn.query<{ id: number }>(
        `INSERT INTO lancamento
           (usuario_id, conta_id, categoria_id, cartao_id, fatura_competencia, fatura_vencimento,
            tipo, descricao, valor_centavos, data, data_vencimento, criado_em, atualizado_em)
         VALUES ($1, $2, $3, $4, '2026-12', '2026-12-20', 'saida', $5, 4200,
                 '2026-12-05', '2026-12-05', $6, $6)
         RETURNING id`,
        [usuarioId, contaId, categoriaId, cartaoId, `Compra fatura ${sufixo}`, agora],
      );
      itemId = Number(item.rows[0]!.id);
    } finally {
      await conn.fechar();
    }

    const payloadOriginal = { cartaoId, competencia: "2026-12" };
    const propostaId = await criarPropostaPendente({
      acao: "pagar_fatura",
      payload: payloadOriginal,
    });
    const payloadEditado = { ...payloadOriginal, contaPagamentoId: segundaContaId };
    const confirmadoRes = await confirmar(propostaId, payloadEditado);
    expect(confirmadoRes.status).toBe(200);
    const confirmado = (await confirmadoRes.json()) as {
      proposta: { status: string; payloadSnapshot: Record<string, unknown>; resumoLegivel: string };
      resultado: {
        fatura: {
          status: string;
          pendenteCents: number;
          itens: Array<{ id: number; pagoEm: string | null; conta: { id: number } }>;
        };
      };
    };
    expect(confirmado.proposta.status).toBe("confirmada");
    expect(confirmado.proposta.payloadSnapshot).toEqual(payloadEditado);
    expect(confirmado.proposta.resumoLegivel).toContain(`via conta #${segundaContaId}`);
    expect(confirmado.resultado.fatura.status).toBe("paga");
    expect(confirmado.resultado.fatura.pendenteCents).toBe(0);
    const itemPago = confirmado.resultado.fatura.itens.find((i) => i.id === itemId);
    expect(itemPago?.conta.id).toBe(segundaContaId);
    expect(itemPago?.pagoEm).not.toBeNull();

    const conn2 = Conexao.abrir(databaseUrl);
    try {
      const row = await conn2.query<{ pago_em: string | null; conta_id: number }>(
        "SELECT pago_em, conta_id FROM lancamento WHERE id = $1",
        [itemId],
      );
      expect(row.rows[0]?.pago_em).not.toBeNull();
      expect(Number(row.rows[0]?.conta_id)).toBe(segundaContaId);
    } finally {
      await conn2.fechar();
    }
    const auditoria = await listarAuditoriaDb(propostaId);
    const execucao = auditoria.find((a) => a.tipo_evento === "execucao");
    expect(execucao?.resumo_payload).toMatchObject({
      payload: payloadEditado,
      payloadHashAnterior: calcularHashPayload(payloadOriginal),
    });
  });

  it("retorna 401 e 403 em RFC 9457 antes de abrir o stream NDJSON", async () => {
    const semSessao = await fetch(
      `${baseUrl}/api/assistente/conversas/1/mensagens/stream`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: baseUrl },
        body: JSON.stringify({ conteudo: "Oi" }),
      },
    );
    expect(semSessao.status).toBe(401);
    expect(semSessao.headers.get("content-type")).toContain("application/problem+json");
    expect(semSessao.headers.get("content-type")).not.toContain("ndjson");
    const problema401 = (await semSessao.json()) as { status: number };
    expect(problema401.status).toBe(401);

    const origemInvalida = await fetch(
      `${baseUrl}/api/assistente/conversas/1/mensagens/stream`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookieSessao,
          Origin: "https://evil.example",
        },
        body: JSON.stringify({ conteudo: "Oi" }),
      },
    );
    expect(origemInvalida.status).toBe(403);
    expect(origemInvalida.headers.get("content-type")).toContain("application/problem+json");
    expect(origemInvalida.headers.get("content-type")).not.toContain("ndjson");
    const problema403 = (await origemInvalida.json()) as { status: number; code?: string };
    expect(problema403.status).toBe(403);
    expect(problema403.code).toBe("origem-invalida");
  });

  it("aplica 429 em RFC 9457 (não NDJSON) antes de abrir o stream quando a cota de requisições estoura", async () => {
    let resposta429: Response | undefined;
    for (let i = 0; i < 80; i += 1) {
      const res = await post("/api/assistente/conversas/1/mensagens/stream", {});
      if (res.status === 429) {
        resposta429 = res;
        break;
      }
      await res.text();
    }
    expect(resposta429).toBeDefined();
    expect(resposta429!.headers.get("content-type")).toContain("application/problem+json");
    expect(resposta429!.headers.get("content-type")).not.toContain("ndjson");
    expect(Number(resposta429!.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    const problema = (await resposta429!.json()) as { status: number; code?: string };
    expect(problema.status).toBe(429);
    expect(problema.code).toBe("cota-excedida");
  });
});
