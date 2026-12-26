import { afterEach, describe, expect, it, vi } from "vitest";
import { decidirNaTransicao, destinoDaGuarda } from "@/app/guardaRotas";
import { requisitar } from "@/api/http";
import { registrarTratamento401, sessao, sessaoStore } from "@/stores/session";

function estadoSessao(overrides: Partial<ReturnType<typeof sessaoStore.getState>> = {}) {
  return {
    status: "autenticado" as const,
    primeiroAcesso: false,
    inicializando: false,
    erroBoot: null,
    bannerExpirado: false,
    formulariosAbertos: 0,
    loginDigitado: "ana",
    ...overrides,
  };
}

function resposta401() {
  return new Response(JSON.stringify({ title: "Não autenticado", status: 401 }), {
    status: 401,
    headers: { "content-type": "application/problem+json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  sessaoStore.setState(estadoSessao({ status: "desconhecido" }));
});

describe("guarda de rotas — regras da origem", () => {
  it("protege rotas internas sem sessão preservando o caminho no redirect", () => {
    expect(
      destinoDaGuarda(
        { pathname: "/lancamentos", search: "?m=2026-12" },
        { status: "anonimo", inicializando: false },
      ),
    ).toBe("/login?redirect=%2Flancamentos%3Fm%3D2026-12");
  });

  it("não redireciona enquanto o boot está em andamento", () => {
    expect(
      destinoDaGuarda(
        { pathname: "/visao-geral", search: "" },
        { status: "desconhecido", inicializando: true },
      ),
    ).toBeNull();
  });

  it("devolve rota autenticada para o redirect sanitizado", () => {
    expect(
      destinoDaGuarda(
        { pathname: "/login", search: "?redirect=%2Fcontas" },
        { status: "autenticado", inicializando: false },
      ),
    ).toBe("/contas");
    expect(
      destinoDaGuarda(
        { pathname: "/login", search: "?redirect=%2F%2Fevil.com" },
        { status: "autenticado", inicializando: false },
      ),
    ).toBe("/visao-geral");
  });

  it("não reexecuta a guarda quando a sessão muda na mesma rota (401 com form aberto)", () => {
    const rota = { pathname: "/lancamentos", search: "" };
    const inicio = decidirNaTransicao(null, {
      chave: "rota-1",
      rota,
      sessao: { status: "autenticado", inicializando: false },
    });
    expect(inicio.destino).toBeNull();

    // 401 global: status vira anonimo, mas a chave da rota não mudou → tela permanece
    const apos401 = decidirNaTransicao(inicio.cache, {
      chave: "rota-1",
      rota,
      sessao: { status: "anonimo", inicializando: false },
    });
    expect(apos401.destino).toBeNull();

    // Próxima transição de rota já encontra sessão anônima → manda para /login
    const transicao = decidirNaTransicao(apos401.cache, {
      chave: "rota-2",
      rota: { pathname: "/contas", search: "" },
      sessao: { status: "anonimo", inicializando: false },
    });
    expect(transicao.destino).toBe("/login?redirect=%2Fcontas");
  });
});

describe("tratamento global de 401", () => {
  it("com formulário aberto mantém a tela e exibe o banner sem redirecionar", async () => {
    sessaoStore.setState(estadoSessao());
    sessao.abrirForm();
    const redirecionar = vi.fn();
    const cancelar = registrarTratamento401(redirecionar, () => ({
      path: "/lancamentos",
      fullPath: "/lancamentos?m=2026-12",
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => resposta401()),
    );

    await expect(requisitar("/api/lancamentos")).rejects.toMatchObject({ status: 401 });

    expect(redirecionar).not.toHaveBeenCalled();
    const estado = sessaoStore.getState();
    expect(estado.status).toBe("anonimo");
    expect(estado.bannerExpirado).toBe(true);
    expect(estado.formulariosAbertos).toBe(1);
    cancelar();
  });

  it("sem formulário aberto redireciona para /login preservando ?redirect=", async () => {
    sessaoStore.setState(estadoSessao());
    const redirecionar = vi.fn();
    const cancelar = registrarTratamento401(redirecionar, () => ({
      path: "/lancamentos",
      fullPath: "/lancamentos?m=2026-12",
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => resposta401()),
    );

    await expect(requisitar("/api/lancamentos")).rejects.toMatchObject({ status: 401 });

    expect(redirecionar).toHaveBeenCalledWith({
      path: "/login",
      query: { redirect: "/lancamentos?m=2026-12" },
    });
    const estado = sessaoStore.getState();
    expect(estado.status).toBe("anonimo");
    expect(estado.bannerExpirado).toBe(false);
    cancelar();
  });
});
