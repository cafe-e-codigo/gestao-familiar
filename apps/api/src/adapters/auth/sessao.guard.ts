/**
 * Guard de sessão — lê o cookie, valida pelo caso de uso (identity vem do
 * AuthGateway, §5.6) e injeta `ator` no request (§9: guard autentica e injeta
 * `Actor` no application).
 *
 * Registrado como `APP_GUARD` global no composition root; rotas públicas do P0
 * (§8) ficam numa allowlist AQUI — assim nenhum controller precisa importar
 * este adaptador (R3).
 */
import { Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { AutenticacaoFalhouError, AuthCasos } from "../../application/index.js";
import type { Ator } from "../../application/index.js";
import { lerTokenDoCookie } from "./cookie.js";

/** §8: healthz/yaml/docs fora do `/api`; status/primeiro-acesso/login públicos. */
const ROTAS_PUBLICAS = new Set([
  "/healthz/live",
  "/healthz/ready",
  "/api/auth/status",
  "/api/auth/primeiro-acesso",
  "/api/auth/login",
]);

/**
 * Assets do Swagger UI (bundle.js, css) também são públicos quando habilitados
 * (ENABLE_DOCS !== "false") — o prefixo cobre `/api/docs` e `/api/docs/*`;
 * rota nova esquecida aqui = 401 (fail-secure por padrão).
 */
const ehPublica = (caminho: string): boolean => {
  if (ROTAS_PUBLICAS.has(caminho)) return true;
  if (process.env.ENABLE_DOCS !== "false") {
    return (
      caminho === "/api.yaml" ||
      caminho === "/api/docs" ||
      caminho.startsWith("/api/docs/")
    );
  }
  return false;
};

interface RequisicaoGuard {
  path: string;
  headers: { cookie?: string };
  ator?: Ator;
}

@Injectable()
export class SessaoGuard implements CanActivate {
  constructor(private readonly authCasos: AuthCasos) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const requisicao = contexto.switchToHttp().getRequest<RequisicaoGuard>();

    if (ehPublica(requisicao.path)) {
      return true;
    }

    const token = lerTokenDoCookie(requisicao.headers.cookie);
    if (token === null) {
      throw new AutenticacaoFalhouError("sessão ausente");
    }

    requisicao.ator = await this.authCasos.verificarSessao(token);
    return true;
  }
}
