/**
 * Clock de sistema — implementa a porta `Clock` (SPEC-TECH II §5.2-5).
 * "Hoje" e atrasado saem daqui, nunca de `new Date()` direto no servidor (§5.2).
 */
import type { Clock } from "../../application/index.js";

export class ClockDeSistema implements Clock {
  /** ISO-8601 UTC `...Z` (colunas `criado_em/atualizado_em`, §5.2). */
  agora(): string {
    return new Date().toISOString();
  }

  /** Dia de calendário pt-BR no `TZ` do env (`.env.example`: America/Sao_Paulo). */
  hoje(): string {
    const fuso = process.env.TZ ?? "America/Sao_Paulo";
    // "sv-SE" formata Date como YYYY-MM-DD no fuso pedido.
    return new Intl.DateTimeFormat("sv-SE", { timeZone: fuso }).format(new Date());
  }
}
