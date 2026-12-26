/**
 * HealthController — ADR-09: `/healthz` é adaptador de infra, fora do prefixo
 * `/api`, fora de caso de uso/domínio (SPEC-TECH I §7; contrato IV §3).
 * `live` = sem I/O; `ready` = `SELECT 1` + `PRAGMA foreign_keys` PELA PORTA do
 * repositório (6ª porta — desvio registrado no relatório T3).
 */
import { Controller, Get, Inject, Res } from "@nestjs/common";
import type { Response } from "express";
import { PORTA_SAUDACAO } from "../../application/index.js";
import type { SaudacaoRepositorio } from "../../application/index.js";

@Controller("healthz")
export class HealthController {
  constructor(
    @Inject(PORTA_SAUDACAO) private readonly saudacao: SaudacaoRepositorio,
  ) {}

  /** 200 sem I/O — processo vivo. */
  @Get("live")
  live(@Res({ passthrough: true }) resposta: Response): void {
    resposta.status(200);
  }

  /** 200 `{"status":"ok","db":"up"}` / 503 `{"status":"degraded","db":"down"}`. */
  @Get("ready")
  async ready(
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<{ status: "ok" | "degraded"; db: "up" | "down" }> {
    const { db } = await this.saudacao.pronto();
    if (db === "up") {
      resposta.status(200);
      return { status: "ok", db };
    }
    resposta.status(503);
    return { status: "degraded", db };
  }
}
