/**
 * Cookie de sessão do lado do guard.
 *
 * ATENÇÃO (R3): o literal `sessao`/parse do header `Cookie` são ESPELHADOS de
 * propósito em `adapters/http/cookies.ts` — adaptadores não se importam.
 */
export const NOME_COOKIE_SESSAO = "sessao";

/** Lê o token bruto do header `Cookie`. */
export function lerTokenDoCookie(headerCookie: string | undefined): string | null {
  if (headerCookie === undefined) return null;
  for (const trecho of headerCookie.split(";")) {
    const [chave, ...resto] = trecho.trim().split("=");
    if (chave === NOME_COOKIE_SESSAO) {
      return resto.join("=");
    }
  }
  return null;
}
