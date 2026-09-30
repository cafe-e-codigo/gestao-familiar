import type { AuthStatus, Login, PrimeiroAcesso, Sessao } from "@orcamento-familiar/contracts";
import { requisitar } from "../http";

/**
 * Endpoints de auth (SPEC-TECH Seção II §8 · §9).
 * `GET /auth/status` é público e define o modo da tela de login (SPEC-UI §2.5);
 * `GET /auth/sessao` devolve 200 com `{ autenticado: true }` ou 401.
 */
export const auth = {
  status: () => requisitar<AuthStatus>("/api/auth/status"),

  sessao: () => requisitar<Sessao>("/api/auth/sessao"),

  login: (corpo: Login) => requisitar<Sessao>("/api/auth/login", { metodo: "POST", corpo }),

  primeiroAcesso: (corpo: PrimeiroAcesso) =>
    requisitar<Sessao>("/api/auth/primeiro-acesso", { metodo: "POST", corpo }),

  logout: () => requisitar<void>("/api/auth/logout", { metodo: "POST" }),
};
