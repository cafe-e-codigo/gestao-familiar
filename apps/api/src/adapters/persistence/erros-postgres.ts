/**
 * Tradução de erros do PostgreSQL (SQLSTATE) → erros de domínio.
 */
import {
  ConflitoDeEstadoError,
  NaoEncontradoError,
  RegistroDuplicadoError,
} from "../../application/index.js";

type ErroPg = Error & { code?: string };

const codigo = (erro: unknown): string | undefined =>
  typeof erro === "object" && erro !== null && "code" in erro
    ? String((erro as ErroPg).code)
    : undefined;

/** SQLSTATE 23505 = unique_violation → 409 registro-duplicado. */
export function ehDuplicado(erro: unknown): boolean {
  return codigo(erro) === "23505";
}

/** SQLSTATE 23503 = foreign_key_violation. */
export function ehForeignKey(erro: unknown): boolean {
  return codigo(erro) === "23503";
}

/** INSERT/UPDATE que estourou FK → 404. */
export function erroDeInsercao(erro: unknown): Error {
  if (ehDuplicado(erro)) return new RegistroDuplicadoError();
  if (ehForeignKey(erro)) return new NaoEncontradoError("Conta ou categoria");
  return erro instanceof Error ? erro : new Error(String(erro));
}

/** DELETE que estourou FK (registro ainda referenciado) → 409. */
export function erroDeExclusao(erro: unknown, recurso: string): Error {
  if (ehForeignKey(erro)) {
    return new ConflitoDeEstadoError(`${recurso} em uso — exclua os lançamentos vinculados primeiro`);
  }
  return erro instanceof Error ? erro : new Error(String(erro));
}
