/**
 * AuthController — SPEC-TECH II §8/§9: status (público) · primeiro-acesso
 * (one-shot + login automático) · login · logout · sessão.
 * Zero regra de negócio aqui: parse Zod → caso de uso → DTO (§4 convenções).
 */
import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { loginSchema, primeiroAcessoSchema } from "orcamento-familiar-contracts";
import type {
  AuthStatus,
  Login,
  PrimeiroAcesso,
  Sessao,
} from "orcamento-familiar-contracts";
import { AutenticacaoFalhouError, AuthCasos } from "../../../application/index.js";
import { ConfigHttp } from "../config.js";
import { lerTokenDoCookie, montarCookieLimpo, montarCookieSessao } from "../cookies.js";
import { ZodBody } from "../validacao.js";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly casos: AuthCasos,
    private readonly config: ConfigHttp,
  ) {}

  /** Público (veredito Spidey→Stark A4). */
  @Get("status")
  async status(): Promise<AuthStatus> {
    return this.casos.status();
  }

  /** One-shot INC-7 → 200 com cookie (login automático, SPEC-UI §2.4). */
  @Post("primeiro-acesso")
  @HttpCode(200)
  async primeiroAcesso(
    @ZodBody(primeiroAcessoSchema) dto: PrimeiroAcesso,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<Sessao> {
    const sessao = await this.casos.primeiroAcesso(dto);
    resposta.setHeader(
      "Set-Cookie",
      montarCookieSessao(sessao.token, sessao.expiraEm, this.config.cookieSecure),
    );
    return { autenticado: true };
  }

  @Post("login")
  @HttpCode(200)
  async login(
    @ZodBody(loginSchema) dto: Login,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<Sessao> {
    const sessao = await this.casos.login(dto);
    resposta.setHeader(
      "Set-Cookie",
      montarCookieSessao(sessao.token, sessao.expiraEm, this.config.cookieSecure),
    );
    return { autenticado: true };
  }

  @Post("logout")
  @HttpCode(204)
  async logout(
    @Req() requisicao: Request,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<void> {
    const token = lerTokenDoCookie(requisicao.headers.cookie);
    if (token !== null) {
      await this.casos.logout(token);
    }
    resposta.setHeader("Set-Cookie", montarCookieLimpo(this.config.cookieSecure));
  }

  /** 200 com sessão válida; 401 sem sessão (guard global). */
  @Get("sessao")
  async sessao(@Req() requisicao: Request): Promise<Sessao> {
    const token = lerTokenDoCookie(requisicao.headers.cookie);
    if (token === null) {
      throw new AutenticacaoFalhouError("sessão ausente");
    }
    return this.casos.sessao(token);
  }
}
