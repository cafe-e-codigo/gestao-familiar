/**
 * AssistenteSegurancaGuard — Guard NestJS pós-SessaoGuard para /api/assistente/*.
 * - Valida Origin/Referer em rotas POST (403 origem-invalida).
 * - Aplica rate limit em memória por ator.usuarioId e por IP (429 + Retry-After).
 */
import { Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import type { Request, Response } from "express";
import { AcessoProibidoError, LimiteExcedidoError } from "../../application/index.js";
import type { Ator } from "../../application/index.js";

interface RegistroJanela {
  contagem: number;
  expiraEm: number;
}

export class ConfigAssistenteSeguranca {
  constructor(
    public readonly origensPermitidas: readonly string[],
    public readonly maxRequisicoesPorUsuario?: number,
    public readonly maxRequisicoesPorIp?: number,
    public readonly janelaMs?: number,
  ) {}
}

export type OpcoesAssistenteSeguranca = ConfigAssistenteSeguranca;

function extrairOrigem(valorHeader: string | undefined): string | null {
  if (!valorHeader) return null;
  try {
    return new URL(valorHeader).origin;
  } catch {
    return null;
  }
}

@Injectable()
export class AssistenteSegurancaGuard implements CanActivate {
  private readonly porUsuario = new Map<number, RegistroJanela>();
  private readonly porIp = new Map<string, RegistroJanela>();
  private readonly maxPorUsuario: number;
  private readonly maxPorIp: number;
  private readonly janelaMs: number;
  private readonly origensPermitidas: Set<string>;

  constructor(opcoes: ConfigAssistenteSeguranca) {
    this.origensPermitidas = new Set(opcoes.origensPermitidas);
    this.maxPorUsuario = opcoes.maxRequisicoesPorUsuario ?? 30;
    this.maxPorIp = opcoes.maxRequisicoesPorIp ?? 60;
    this.janelaMs = opcoes.janelaMs ?? 60_000;
  }

  canActivate(contexto: ExecutionContext): boolean {
    const http = contexto.switchToHttp();
    const req = http.getRequest<Request & { ator?: Ator }>();
    const res = http.getResponse<Response>();

    const metodo = req.method.toUpperCase();
    if (metodo === "POST" || metodo === "DELETE") {
      this.validarOrigem(req);
    }

    const agora = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || "desconhecido";
    this.verificarJanela(this.porIp, ip, this.maxPorIp, agora, res);

    if (req.ator?.usuarioId !== undefined) {
      this.verificarJanela(
        this.porUsuario,
        req.ator.usuarioId,
        this.maxPorUsuario,
        agora,
        res,
      );
    }

    return true;
  }

  private validarOrigem(req: Request): void {
    const originHeader =
      typeof req.headers.origin === "string" ? req.headers.origin : undefined;
    const refererHeader =
      typeof req.headers.referer === "string" ? req.headers.referer : undefined;

    const origem = extrairOrigem(originHeader) ?? extrairOrigem(refererHeader);
    if (origem === null) {
      throw new AcessoProibidoError(
        "Cabeçalho Origin ou Referer obrigatório para esta operação.",
        "origem-invalida",
      );
    }

    const host = typeof req.headers.host === "string" ? req.headers.host : "";
    const forwardedHostRaw = req.headers["x-forwarded-host"];
    const forwardedHost =
      typeof forwardedHostRaw === "string"
        ? (forwardedHostRaw.split(",")[0]?.trim() ?? "")
        : "";
    const hostsPermitidos = [host, forwardedHost].filter((h) => h.length > 0);
    const ehSameOrigin = hostsPermitidos.some(
      (h) => origem === `http://${h}` || origem === `https://${h}`,
    );

    if (ehSameOrigin || this.origensPermitidas.has(origem)) {
      return;
    }

    throw new AcessoProibidoError(
      "Origem da requisição não autorizada.",
      "origem-invalida",
    );
  }

  private verificarJanela<K>(
    mapa: Map<K, RegistroJanela>,
    chave: K,
    limite: number,
    agora: number,
    res: Response,
  ): void {
    if (mapa.size > 2000) {
      for (const [k, reg] of mapa) {
        if (reg.expiraEm <= agora) mapa.delete(k);
      }
    }

    const atual = mapa.get(chave);
    if (!atual || atual.expiraEm <= agora) {
      mapa.set(chave, { contagem: 1, expiraEm: agora + this.janelaMs });
      return;
    }

    atual.contagem += 1;
    if (atual.contagem > limite) {
      const retryAfter = Math.max(1, Math.ceil((atual.expiraEm - agora) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      throw new LimiteExcedidoError(
        "Muitas requisições ao assistente. Aguarde alguns instantes.",
        "cota-excedida",
      );
    }
  }
}
