/**
 * Middlewares de segurança da borda HTTP (headers + rate limiting em rotas de auth).
 */
import type { NextFunction, Request, Response } from "express";

/** Headers defensivos sem dependência externa (OWASP ASVS V14). */
export function headersSeguranca(
  requisicao: Request,
  resposta: Response,
  proximo: NextFunction,
): void {
  resposta.setHeader("X-Content-Type-Options", "nosniff");
  resposta.setHeader("X-Frame-Options", "DENY");
  resposta.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  resposta.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  if (requisicao.path.startsWith("/api/")) {
    resposta.setHeader("Cache-Control", "no-store");
  }
  proximo();
}

interface RegistroJanela {
  contagem: number;
  expiraEm: number;
}

/**
 * Limitador em memória (sliding/fixed window por IP) para endpoints de auth.
 * Protege contra força bruta mantendo resposta RFC 9457 (`application/problem+json`).
 */
export function criarLimitadorAuth(
  maxTentativas = 15,
  janelaMs = 15 * 60 * 1000,
): (req: Request, res: Response, next: NextFunction) => void {
  const registros = new Map<string, RegistroJanela>();
  const rotasAlvo = new Set(["/api/auth/login", "/api/auth/primeiro-acesso"]);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== "POST" || !rotasAlvo.has(req.path)) {
      next();
      return;
    }

    const agora = Date.now();
    // Limpa entradas expiradas esporadicamente para evitar crescimento infinito
    if (registros.size > 1000) {
      for (const [chave, reg] of registros) {
        if (reg.expiraEm <= agora) registros.delete(chave);
      }
    }

    const chave = req.ip || req.socket.remoteAddress || "desconhecido";
    const atual = registros.get(chave);

    if (!atual || atual.expiraEm <= agora) {
      registros.set(chave, { contagem: 1, expiraEm: agora + janelaMs });
      next();
      return;
    }

    atual.contagem += 1;
    if (atual.contagem > maxTentativas) {
      const retryAfter = Math.max(1, Math.ceil((atual.expiraEm - agora) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).type("application/problem+json").json({
        type: "/problems/rate-limited",
        title: "Muitas tentativas",
        status: 429,
        detail: "Muitas tentativas de autenticação. Aguarde alguns instantes.",
        instance: req.originalUrl,
      });
      return;
    }

    next();
  };
}
