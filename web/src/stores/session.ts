import { defineStore } from "pinia";
import { ErroApi, aoReceber401 } from "@/api/http";
import { auth } from "@/api/modules/auth";
import { useCatalogosStore } from "./catalogos";

export type StatusSessao = "desconhecido" | "anonimo" | "autenticado";

/**
 * SPEC-UI §5.1 — store `session`:
 *  - boot: `GET /auth/status` → `configurado` define o modo de /login;
 *  - `GET /auth/sessao` confirma sessão;
 *  - `401` global vira `anonimo` (exceto com form aberto → banner, INV-UI-1.4).
 */
export const useSessaoStore = defineStore("sessao", {
  state: () => ({
    status: "desconhecido" as StatusSessao,
    primeiroAcesso: false,
    inicializando: true,
    erroBoot: null as ErroApi | null,
    bannerExpirado: false,
    formulariosAbertos: 0,
    /** Usuário digitado no login (o contrato não expõe nome — Sessao = `{autenticado}`) + rótulo de fallback. */
    loginDigitado: null as string | null,
  }),
  getters: {
    autenticado: (estado): boolean => estado.status === "autenticado",
    nomeUsuario: (estado): string =>
      estado.loginDigitado && estado.loginDigitado.trim()
        ? estado.loginDigitado.trim()
        : "Usuário local",
  },
  actions: {
    /**
     * Boot único da SPA — chamado pelo guard de rota.
     * `silencioso` re-consulta status/sessão sem voltar ao skelêtone de boot
     * (usado quando o servidor responde `409 ja-configurado`).
     */
    async iniciar(silencioso = false) {
      if (!silencioso) this.inicializando = true;
      this.erroBoot = null;
      try {
        const status = await auth.status();
        this.primeiroAcesso = !status.configurado;

        if (!status.configurado) {
          this.status = "anonimo";
          return;
        }

        try {
          await auth.sessao();
          this.status = "autenticado";
          await useCatalogosStore().carregar();
        } catch (erro) {
          if (erro instanceof ErroApi && erro.ehSessaoExpirada) {
            this.status = "anonimo";
            return;
          }
          throw erro;
        }
      } catch (erro) {
        // rede/timeout/5xx → sem sessão possível; a tela de login mostra o erro
        this.status = "anonimo";
        this.erroBoot = erro instanceof ErroApi ? erro : new ErroApi(0, null, true);
      } finally {
        if (!silencioso) this.inicializando = false;
      }
    },

    async entrar(usuario: string, senha: string) {
      await auth.login({ usuario, senha });
      this.loginDigitado = usuario;
      this.status = "autenticado";
      this.primeiroAcesso = false;
      this.bannerExpirado = false;
      await useCatalogosStore().carregar();
    },

    /** Primeiro acesso (one-shot): cria usuário + categorias padrão (INC-7). */
    async criarSenhaInicial(senha: string) {
      await auth.primeiroAcesso({ senha });
      this.loginDigitado = null;
      this.status = "autenticado";
      this.primeiroAcesso = false;
      this.bannerExpirado = false;
      await useCatalogosStore().carregar();
    },

    async sair() {
      try {
        await auth.logout();
      } finally {
        this.status = "anonimo";
        this.loginDigitado = null;
        useCatalogosStore().limpar();
      }
    },

    /** INV-UI-1.4: conta forms abertos para o ramo de 401 sem redirect. */
    abrirForm() {
      this.formulariosAbertos += 1;
    },
    fecharForm() {
      this.formulariosAbertos = Math.max(0, this.formulariosAbertos - 1);
    },
    dispensarBanner() {
      this.bannerExpirado = false;
    },
  },
});

/**
 * Ramo único de 401 (SPEC-UI §7): com form aberto → banner, sem redirect;
 * sem form → `/login` preservando `?redirect=` da rota atual.
 * Registrado uma vez, em `main.ts` (fora do store p/ evitar ciclo com o router).
 */
export function registrarTratamento401(
  obterSessao: () => ReturnType<typeof useSessaoStore>,
  redirecionar: (destino: { path: string; query: Record<string, string> }) => void,
  rotaAtual: () => { path: string; fullPath: string },
): () => void {
  return aoReceber401((caminho) => {
    const sessao = obterSessao();
    if (sessao.inicializando && caminho === "/api/auth/sessao") {
      return;
    }
    // sessão real perdida: sem isso o guard mandaria de volta para a rota (laço)
    sessao.status = "anonimo";
    if (sessao.formulariosAbertos > 0) {
      sessao.bannerExpirado = true;
      return;
    }
    const atual = rotaAtual();
    if (atual.path === "/login") return;
    redirecionar({ path: "/login", query: { redirect: atual.fullPath } });
  });
}
