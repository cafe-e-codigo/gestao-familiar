/**
 * contracts/ — fonte única do contrato (SPEC-TECH Seção II §3).
 * Validação da fronteira, geração do OpenAPI e tipos do front (`z.infer`)
 * saem todos daqui; `openapi.yaml` é projeção GERADA, nunca escrito à mão.
 */
export * from "./common";
export * from "./erros";
export * from "./auth";
export * from "./contas";
export * from "./categorias";
export * from "./lancamentos";
export * from "./relatorios";
export * from "./cartoes";
export * from "./assistente";
