import type { ExecutionContext } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { AssistenteSegurancaGuard } from "../src/adapters/http/assistente-seguranca.guard.js";
import { CircuitBreaker } from "../src/adapters/http/circuit-breaker.js";
import { carregarConfigProvedorLLM } from "../src/adapters/http/provedor-llm-config.js";
import { ProvedorLLMOpenAIAdapter } from "../src/adapters/http/provedor-llm-openai.adapter.js";
import {
  AcessoProibidoError,
  LimiteExcedidoError,
  ServicoIndisponivelError,
  TempoEsgotadoError,
} from "../src/application/index.js";

function criarContextoMock(opts: {
  method: string;
  headers?: Record<string, string>;
  ip?: string;
  usuarioId?: number;
}): {
  contexto: ExecutionContext;
  headersResposta: Record<string, string>;
} {
  const headersResposta: Record<string, string> = {};
  const req = {
    method: opts.method,
    headers: opts.headers ?? {},
    ip: opts.ip ?? "127.0.0.1",
    ator: opts.usuarioId !== undefined ? { usuarioId: opts.usuarioId } : undefined,
  };
  const res = {
    setHeader: (nome: string, valor: string) => {
      headersResposta[nome] = valor;
    },
  };
  const contexto = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;

  return { contexto, headersResposta };
}

describe("Assistente — Segurança HTTP, Circuit Breaker e Timeout", () => {
  it("valida Origin/Referer em POST (403) e aplica rate limit por usuário e IP (429 + Retry-After)", () => {
    const guard = new AssistenteSegurancaGuard({
      origensPermitidas: ["http://localhost:5173"],
      maxRequisicoesPorUsuario: 2,
      maxRequisicoesPorIp: 5,
      janelaMs: 60_000,
    });

    // POST sem Origin/Referer -> 403
    const semOrigem = criarContextoMock({ method: "POST", usuarioId: 1 });
    expect(() => guard.canActivate(semOrigem.contexto)).toThrow(AcessoProibidoError);

    // POST com Origin inválida -> 403
    const origemInvalida = criarContextoMock({
      method: "POST",
      headers: { origin: "https://evil.example" },
      usuarioId: 1,
    });
    expect(() => guard.canActivate(origemInvalida.contexto)).toThrow(AcessoProibidoError);

    // GET sem Origin é permitido
    const getOk = criarContextoMock({ method: "GET", usuarioId: 1 });
    expect(guard.canActivate(getOk.contexto)).toBe(true);

    // POST com Origin válida -> 2ª requisição passa, 3ª excede limite por usuário (429 + Retry-After)
    const postOk = criarContextoMock({
      method: "POST",
      headers: { origin: "http://localhost:5173" },
      usuarioId: 1,
    });
    expect(guard.canActivate(postOk.contexto)).toBe(true);

    const postExcedido = criarContextoMock({
      method: "POST",
      headers: { referer: "http://localhost:5173/assistente" },
      usuarioId: 1,
    });
    expect(() => guard.canActivate(postExcedido.contexto)).toThrow(LimiteExcedidoError);
    expect(Number(postExcedido.headersResposta["Retry-After"])).toBeGreaterThanOrEqual(1);
  });

  it("abre circuit breaker após falhas consecutivas (503) e mapeia timeout para 504", async () => {
    let agora = 1_000;
    const cb = new CircuitBreaker({
      limiteFalhas: 2,
      tempoAbertoMs: 10_000,
      agoraMs: () => agora,
    });
    const config = carregarConfigProvedorLLM({
      AI_ENABLED: "true",
      AI_PROVIDER: "openai",
      AI_PROVIDER_API_KEY: "test-key",
    });

    const timeoutErro = new Error("The operation timed out");
    timeoutErro.name = "TimeoutError";

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(timeoutErro)
      .mockResolvedValueOnce(new Response("erro", { status: 500 }));

    const adapter = new ProvedorLLMOpenAIAdapter(config, cb, fetchMock);

    // 1ª falha: timeout -> 504
    await expect(
      adapter.gerarResposta({
        mensagens: [{ papel: "user", conteudo: "oi" }],
        tools: [],
      }),
    ).rejects.toBeInstanceOf(TempoEsgotadoError);

    // 2ª falha: 500 -> 503 e abre o circuit breaker
    await expect(
      adapter.gerarResposta({
        mensagens: [{ papel: "user", conteudo: "oi" }],
        tools: [],
      }),
    ).rejects.toBeInstanceOf(ServicoIndisponivelError);

    expect(cb.getEstado()).toBe("aberto");

    // 3ª chamada com circuito aberto não chama fetch
    await expect(
      adapter.gerarResposta({
        mensagens: [{ papel: "user", conteudo: "oi" }],
        tools: [],
      }),
    ).rejects.toBeInstanceOf(ServicoIndisponivelError);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Após cooldown, meio-aberto permite sonda e fecha em sucesso
    agora += 10_001;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: "gpt-4.1-mini",
          choices: [{ message: { content: "olá" } }],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const ok = await adapter.gerarResposta({
      mensagens: [{ papel: "user", conteudo: "oi" }],
      tools: [],
    });
    expect(ok.conteudo).toBe("olá");
    expect(cb.getEstado()).toBe("fechado");
  });
});
