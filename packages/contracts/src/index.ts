/**
 * contracts/ — fonte única do contrato (SPEC-TECH Seção II §3).
 * Validação da fronteira, geração do OpenAPI e tipos do front (`z.infer`)
 * saem todos daqui; `openapi.yaml` é projeção GERADA, nunca escrito à mão.
 */
export * from "./common.js";
export * from "./erros.js";
export * from "./auth.js";
export * from "./contas.js";
export * from "./categorias.js";
export * from "./lancamentos.js";
export * from "./relatorios.js";
export * from "./cartoes.js";
export * from "./assistente.js";
export * from "./investimentos.js";
