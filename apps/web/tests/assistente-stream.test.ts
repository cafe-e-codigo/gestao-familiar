import { afterEach, describe, expect, it, vi } from "vitest";
import { eventoAssistenteStreamSchema } from "orcamento-familiar-contracts";
import type { EventoAssistenteStream } from "orcamento-familiar-contracts";
import { ErroApi, requisitarStreamNdjson } from "../src/api/http";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requisitarStreamNdjson", () => {
  it("lê NDJSON em chunks arbitrários e valida cada evento pelo schema", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      '{"tipo":"progresso","etapa":"consultando_dados","detalhe":"Consultando dados"}\n{"tipo":"progres',
      'so","etapa":"montando_resposta","detalhe":"Preparando"}\nlinha-invalida\n',
      '{"tipo":"erro","status":429,"detail":"Cota atingida","code":"cota-excedida"}\n',
    ];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
    const fetchMock = vi.fn(async () =>
      new Response(stream, {
        status: 200,
        headers: { "content-type": "application/x-ndjson" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const eventos: EventoAssistenteStream[] = [];
    await requisitarStreamNdjson<EventoAssistenteStream>("/api/assistente/x/stream", {
      corpo: { conteudo: "Resumo" },
      validarEvento: (valor) => {
        const resultado = eventoAssistenteStreamSchema.safeParse(valor);
        return resultado.success ? resultado.data : null;
      },
      onEvento: (evento) => eventos.push(evento),
    });

    expect(eventos).toEqual([
      { tipo: "progresso", etapa: "consultando_dados", detalhe: "Consultando dados" },
      { tipo: "progresso", etapa: "montando_resposta", detalhe: "Preparando" },
      { tipo: "erro", status: 429, detail: "Cota atingida", code: "cota-excedida" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(init.body).toBe(JSON.stringify({ conteudo: "Resumo" }));
  });

  it("propaga erro HTTP como ErroApi com o Problem do servidor", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ type: "/problems/servico-indisponivel", title: "Indisponível", status: 503 }),
          { status: 503, headers: { "content-type": "application/problem+json" } },
        ),
      ),
    );
    await expect(
      requisitarStreamNdjson("/api/assistente/x/stream", {
        corpo: {},
        validarEvento: (valor) => valor as EventoAssistenteStream,
        onEvento: () => {},
      }),
    ).rejects.toMatchObject({ status: 503 });
  });

  it("transforma falha de rede durante o stream em ErroApi de rede", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error("queda"));
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(stream, { status: 200 })),
    );
    await expect(
      requisitarStreamNdjson("/api/assistente/x/stream", {
        corpo: {},
        validarEvento: (valor) => valor as EventoAssistenteStream,
        onEvento: () => {},
      }),
    ).rejects.toBeInstanceOf(ErroApi);
  });
});
