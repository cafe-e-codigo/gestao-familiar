import { ErroApi, aoReceber401 } from "@/api/http";
import { auth } from "@/api/modules/auth";
import { catalogos } from "./catalogos";
import { createStore } from "./createStore";

export type StatusSessao = "desconhecido" | "anonimo" | "autenticado";

export interface SessaoEstado {
  status: StatusSessao;
  primeiroAcesso: boolean;
  inicializando: boolean;
  erroBoot: ErroApi | null;
  bannerExpirado: boolean;
  formulariosAbertos: number;
  loginDigitado: string | null;
}

/**
 * SPEC-UI §5.1 — store `session`:
 *  - boot: `GET /auth/status` → `configurado` define o modo de /login;
 *  - `GET /auth/sessao` confirma sessão;
 *  - `401` global vira `anonimo` (exceto com form aberto → banner).
 */
export const sessaoStore = createStore<SessaoEstado>({
  status: "desconhecido",
  primeiroAcesso: false,
  inicializando: true,
  erroBoot: null,
  bannerExpirado: false,
  formulariosAbertos: 0,
  loginDigitado: null,
});

export const sessao = {
  async iniciar(silencioso = false) {
    if (!silencioso) sessaoStore.setState({ inicializando: true });
    sessaoStore.setState({ erroBoot: null });
    try {
      const status = await auth.status();
      sessaoStore.setState({ primeiroAcesso: !status.configurado });

      if (!status.configurado) {
        sessaoStore.setState({ status: "anonimo" });
        return;
      }

      try {
        await auth.sessao();
        sessaoStore.setState({ status: "autenticado" });
        await catalogos.carregar();
      } catch (erro) {
        if (erro instanceof ErroApi && erro.ehSessaoExpirada) {
          sessaoStore.setState({ status: "anonimo" });
          return;
        }
        throw erro;
      }
    } catch (erro) {
      sessaoStore.setState({
        status: "anonimo",
        erroBoot: erro instanceof ErroApi ? erro : new ErroApi(0, null, true),
      });
    } finally {
      if (!silencioso) sessaoStore.setState({ inicializando: false });
    }
  },

  async entrar(usuario: string, senha: string) {
    await auth.login({ usuario, senha });
    sessaoStore.setState({
      loginDigitado: usuario,
      status: "autenticado",
      primeiroAcesso: false,
      bannerExpirado: false,
    });
    await catalogos.carregar();
  },

  async criarSenhaInicial(senha: string) {
    await auth.primeiroAcesso({ senha });
    sessaoStore.setState({
      loginDigitado: null,
      status: "autenticado",
      primeiroAcesso: false,
      bannerExpirado: false,
    });
    await catalogos.carregar();
  },

  async sair() {
    try {
      await auth.logout();
    } finally {
      sessaoStore.setState({ status: "anonimo", loginDigitado: null });
      catalogos.limpar();
    }
  },

  abrirForm() {
    sessaoStore.setState((estado) => ({ formulariosAbertos: estado.formulariosAbertos + 1 }));
  },
  fecharForm() {
    sessaoStore.setState((estado) => ({
      formulariosAbertos: Math.max(0, estado.formulariosAbertos - 1),
    }));
  },
  dispensarBanner() {
    sessaoStore.setState({ bannerExpirado: false });
  },
};

export function useSessaoStore() {
  const estado = sessaoStore.useStore();
  return {
    ...sessao,
    ...estado,
    autenticado: estado.status === "autenticado",
    nomeUsuario:
      estado.loginDigitado && estado.loginDigitado.trim()
        ? estado.loginDigitado.trim()
        : "Usuário local",
  };
}

/**
 * Ramo único de 401 (SPEC-UI §7): com form aberto → banner, sem redirect;
 * sem form → `/login` preservando `?redirect=` da rota atual.
 */
export function registrarTratamento401(
  redirecionar: (destino: { path: string; query: Record<string, string> }) => void,
  rotaAtual: () => { path: string; fullPath: string },
): () => void {
  return aoReceber401((caminho) => {
    const estado = sessaoStore.getState();
    if (estado.inicializando && caminho === "/api/auth/sessao") {
      return;
    }
    sessaoStore.setState({ status: "anonimo" });
    if (estado.formulariosAbertos > 0) {
      sessaoStore.setState({ bannerExpirado: true });
      return;
    }
    const atual = rotaAtual();
    if (atual.path === "/login") return;
    redirecionar({ path: "/login", query: { redirect: atual.fullPath } });
  });
}
