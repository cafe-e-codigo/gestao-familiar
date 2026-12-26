/**
 * Garante que o parâmetro `?redirect=` aponte apenas para uma rota interna da SPA,
 * bloqueando Open Redirects (`//evil.com`, `/\evil.com`, URLs absolutas ou CRLF).
 */
export function sanitizarRedirect(valor: unknown, fallback = "/visao-geral"): string {
  if (typeof valor !== "string") return fallback;
  const limpo = valor.trim();
  if (!limpo.startsWith("/")) return fallback;
  if (limpo.startsWith("//") || limpo.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(limpo) || limpo.includes("://")) return fallback;
  return limpo;
}
