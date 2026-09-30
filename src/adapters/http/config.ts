/**
 * Configuração da borda HTTP (12-factor III: só env, com default no
 * `.env.example`). O tipo vive aqui (adapters) — infrastructure injeta o valor
 * (R7: nada importa infrastructure).
 */
export class ConfigHttp {
  constructor(readonly cookieSecure: boolean) {}
}
