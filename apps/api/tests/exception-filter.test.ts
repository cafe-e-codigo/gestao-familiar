/**
 * Filtro de exceções — garante RFC 9457 e que logs 5xx nunca imprimam
 * credenciais/URLs sensíveis, preservando stack útil para diagnóstico.
 */
import type { ArgumentsHost } from "@nestjs/common";
import { NotFoundException } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FiltroDeExcecoes,
  formatarExcecaoParaLog,
} from "../src/adapters/http/exception-filter.js";

function criarHost(originalUrl = "/api/contas") {
  const resposta = {
    status: vi.fn(),
    type: vi.fn(),
    json: vi.fn(),
  };
  resposta.status.mockReturnValue(resposta);
  resposta.type.mockReturnValue(resposta);

  const host = {
    switchToHttp: () => ({
      getResponse: () => resposta,
      getRequest: () => ({ originalUrl }),
    }),
  } as unknown as ArgumentsHost;

  return { host, resposta };
}

describe("FiltroDeExcecoes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("mascara segredos em URLs de banco e genéricas preservando a stack", () => {
    const erro = new Error(
      "falha ao conectar postgres://app:segredo-db@172.25.0.2:5432/app e https://user:token-secreto@exemplo.com/x",
    );

    const log = formatarExcecaoParaLog(erro);

    expect(log).not.toContain("segredo-db");
    expect(log).not.toContain("token-secreto");
    expect(log).toContain("postgres://app:***@172.25.0.2:5432/app");
    expect(log).toContain("https://user:***@exemplo.com/x");
    expect(log).toContain("Error: falha ao conectar");
    expect(log).toContain("exception-filter.test.ts");
  });

  it("mascara também a causa encadeada", () => {
    const causa = new Error("postgres://app:senha-causa@db:5432/app");
    const erro = new Error("erro externo", { cause: causa });

    const log = formatarExcecaoParaLog(erro);

    expect(log).not.toContain("senha-causa");
    expect(log).toContain("Causa:");
  });

  it("responde 500 genérico e registra log mascarado para exceção desconhecida", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { host, resposta } = criarHost();
    const filtro = new FiltroDeExcecoes();

    filtro.catch(
      new Error("falha postgres://u:senha-vazada@db:5432/app"),
      host,
    );

    expect(resposta.status).toHaveBeenCalledWith(500);
    expect(resposta.type).toHaveBeenCalledWith("application/problem+json");
    const corpo = resposta.json.mock.calls[0]?.[0] as {
      status: number;
      detail: string;
    };
    expect(corpo.status).toBe(500);
    expect(corpo.detail).toBe("Erro interno do servidor");
    expect(JSON.stringify(corpo)).not.toContain("senha-vazada");

    const logado = spy.mock.calls.map((chamada) => chamada.join(" ")).join("\n");
    expect(logado).toContain("[erro-5xx]");
    expect(logado).not.toContain("senha-vazada");
    expect(logado).toContain("postgres://u:***@db:5432/app");
  });

  it("não registra log nem altera o comportamento HTTP de respostas 4xx", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { host, resposta } = criarHost("/api/inexistente");
    const filtro = new FiltroDeExcecoes();

    filtro.catch(new NotFoundException("Recurso não encontrado"), host);

    expect(spy).not.toHaveBeenCalled();
    expect(resposta.status).toHaveBeenCalledWith(404);
    expect(resposta.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 404,
        detail: "Recurso não encontrado",
        instance: "/api/inexistente",
      }),
    );
  });
});
