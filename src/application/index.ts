/**
 * application/ — casos de uso, portas e comandos (SPEC-TECH II §5).
 * Re-exporta o domínio como "tipos publicados pela aplicação" (matriz §3.3:
 * adapters usam tipos daqui em vez de importar `domain/` diretamente).
 */
export * from "../domain";
export * from "./ator";
export * from "./portas";
export * from "./comandos";
export * from "./casos-de-uso";
export * from "./assistente-casos";
