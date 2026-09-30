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
import { AutenticacaoFalhouError, AuthCasos } from "../../application";
import type { Ator } from "../../application";
import { lerTokenDoCookie } from "./cookie";

/** §8: healthz/yaml/docs fora do `/api`; status/primeiro-acesso/login públicos. */
const ROTAS_PUBLICAS = new Set([
  "/healthz/live",
  "/healthz/ready",
  "/api.yaml",
  "/api/docs",
  "/api/auth/status",
  "/api/auth/primeiro-acesso",
  "/api/auth/login",
]);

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

    if (ROTAS_PUBLICAS.has(requisicao.path)) {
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
