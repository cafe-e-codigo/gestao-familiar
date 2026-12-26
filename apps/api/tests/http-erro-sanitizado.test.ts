/**
 * Bordagem HTTP do filtro global: erro 500 sempre retorna RFC 9457 genérico e
 * o log server-side mascara segredos (URL de banco e userinfo de URL).
 */
import "reflect-metadata";
import { Controller, Get, Module } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { APP_FILTER, NestFactory } from "@nestjs/core";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { FiltroDeExcecoes } from "../src/adapters/http/exception-filter.js";

const SEGREDO_DB = "senha-super-secreta-db";
const SEGREDO_URL = "token-ultra-secreto-url";

@Controller("boom")
class BoomController {
  @Get()
  falhar(): never {
    const causa = new Error(
      `falha interna https://user:${SEGREDO_URL}@exemplo.com/x`,
    );
    throw new Error(
      `explosão inesperada postgres://app:${SEGREDO_DB}@127.0.0.1:5432/app`,
      { cause: causa },
    );
  }
}

@Module({
  controllers: [BoomController],
  providers: [{ provide: APP_FILTER, useClass: FiltroDeExcecoes }],
})
class ErroSanitizadoModule {}

describe("HTTP — erro 500 sanitizado sem vazar segredo no log", () => {
  let app: INestApplication;
  let baseUrl = "";
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    app = await NestFactory.create(ErroSanitizadoModule, { logger: false });
    await app.listen(0, "127.0.0.1");
    const addr = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(() => {
    consoleErrorSpy.mockClear();
  });

  afterAll(async () => {
    await app?.close();
    consoleErrorSpy?.mockRestore();
  });

  it("responde problem+json 500 genérico e mascara o segredo no log", async () => {
    const res = await fetch(`${baseUrl}/boom`);
    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    const texto = await res.text();
    expect(texto).not.toContain(SEGREDO_DB);
    expect(texto).not.toContain(SEGREDO_URL);
    const corpo = JSON.parse(texto) as { status: number; detail: string };
    expect(corpo.status).toBe(500);
    expect(corpo.detail).toBe("Erro interno do servidor");

    const logado = consoleErrorSpy.mock.calls
      .map((chamada: unknown[]) => chamada.map(String).join(" "))
      .join("\n");
    expect(logado).toContain("[erro-5xx]");
    expect(logado).not.toContain(SEGREDO_DB);
    expect(logado).not.toContain(SEGREDO_URL);
    expect(logado).toContain("postgres://app:***@127.0.0.1:5432/app");
    expect(logado).toContain("https://user:***@exemplo.com/x");
  });
});
