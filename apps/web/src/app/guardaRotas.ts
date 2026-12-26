import type { StatusSessao } from "@/stores/session";
import { sanitizarRedirect } from "./redirect";

export interface RotaAtual {
  pathname: string;
  search: string;
}

export interface EstadoSessaoGuarda {
  status: StatusSessao;
  inicializando: boolean;
}

export interface CacheGuarda {
  chave: string;
  destino: string | null;
}

/**
 * Regra do guard de rotas (espelha `router.beforeEach` da origem):
 *  - rota protegida sem sessão → `/login?redirect=` (preserva a rota);
 *  - `/login` já autenticado → volta para o `redirect` sanitizado;
 *  - `/login` com status desconhecido → `/visao-geral`.
 */
export function destinoDaGuarda(rota: RotaAtual, sessao: EstadoSessaoGuarda): string | null {
  if (sessao.inicializando) return null;

  const ehLogin = rota.pathname === "/login";

  if (!ehLogin && sessao.status !== "autenticado") {
    const fullPath = `${rota.pathname}${rota.search}`;
    return `/login?redirect=${encodeURIComponent(fullPath)}`;
  }

  if (ehLogin && sessao.status === "autenticado") {
    const params = new URLSearchParams(rota.search);
    return sanitizarRedirect(params.get("redirect"));
  }

  if (ehLogin && sessao.status === "desconhecido") {
    return "/visao-geral";
  }

  return null;
}

/**
 * Avalia o guard somente quando a chave da rota muda (transição de rota),
 * como o `beforeEach` do Vue Router. Mudanças de sessão na mesma rota — por
 * exemplo um 401 com formulário aberto — não reexecutam o guard: a tela
 * permanece montada para exibir o banner "Sua sessão expirou".
 */
export function decidirNaTransicao(
  cache: CacheGuarda | null,
  entrada: { chave: string; rota: RotaAtual; sessao: EstadoSessaoGuarda },
): { cache: CacheGuarda | null; destino: string | null } {
  if (entrada.sessao.inicializando) return { cache, destino: null };
  if (cache && cache.chave === entrada.chave) return { cache, destino: cache.destino };

  const destino = destinoDaGuarda(entrada.rota, entrada.sessao);
  return { cache: { chave: entrada.chave, destino }, destino };
}
