/**
 * application/ — casos de uso, portas e comandos (SPEC-TECH II §5).
 * Re-exporta o domínio como "tipos publicados pela aplicação" (matriz §3.3:
 * adapters usam tipos daqui em vez de importar `domain/` diretamente).
 */
export * from '../domain/index.js';
export * from './ator.js';
export * from './portas.js';
export * from './comandos.js';
export * from './casos-de-uso.js';
export * from './catalogo-capacidades.js';
export * from './assistente-casos.js';
export * from './investimentos-casos.js';
