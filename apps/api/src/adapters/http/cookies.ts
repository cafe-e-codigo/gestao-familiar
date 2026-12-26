/**
 * Cookie de sessão na borda HTTP.
 *
 * ATENÇÃO (R3 — nenhum adaptador importa outro): o literal `sessao` e o parse
 * do header `Cookie` são ESPELHADOS de propósito em `adapters/auth/cookie.ts`
 * (guard). Duplicação consciente e registrada no relatório T3.
 */
export const NOME_COOKIE_SESSAO = "sessao";

const ATTRS = "HttpOnly; SameSite=Lax; Path=/";

/** Lê o token bruto do header `Cookie` (usado por logout/sessão). */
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

/** `Set-Cookie` com expiração alinhada ao TTL 7 dias (expira_em devolvido pelo gateway). */
export function montarCookieSessao(
  token: string,
  expiraEm: string,
  secure: boolean,
): string {
  const expires = new Date(expiraEm).toUTCString();
  return `${NOME_COOKIE_SESSAO}=${token}; ${ATTRS}; Expires=${expires}${secure ? "; Secure" : ""}`;
}

/** Logout: limpa o cookie (mesma vida do cookie de sessão). */
export function montarCookieLimpo(secure: boolean): string {
  return `${NOME_COOKIE_SESSAO}=; ${ATTRS}; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure ? "; Secure" : ""}`;
}
