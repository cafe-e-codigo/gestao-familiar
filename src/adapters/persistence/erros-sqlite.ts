/**
 * Tradução de erros do SQLite → erros de domínio (o adaptador fala SQL, o
 * exception filter fala RFC 9457; nada de código de domínio vira SQLite aqui).
 */
import {
  ConflitoDeEstadoError,
  NaoEncontradoError,
  RegistroDuplicadoError,
} from "../../application";

type ErroSqlite = Error & { code?: string };

const codigo = (erro: unknown): string | undefined =>
  typeof erro === "object" && erro !== null && "code" in erro
    ? String((erro as ErroSqlite).code)
    : undefined;

/**
 * Chave `ux_conta_usuario_nome` / `ux_categoria_usuario_nome` violada →
 * 409 `registro-duplicado` (enum fechado do contrato).
 */
export function ehDuplicado(erro: unknown): boolean {
  const code = codigo(erro);
  return code === "SQLITE_CONSTRAINT_UNIQUE" || code === "SQLITE_CONSTRAINT_PRIMARYKEY";
}

export function ehForeignKey(erro: unknown): boolean {
  return codigo(erro) === "SQLITE_CONSTRAINT_FOREIGNKEY";
}

/** INSERT que estourou FK (conta/categoria inexistente — corrida de exclusão) → 404. */
export function erroDeInsercao(erro: unknown): Error {
  if (ehDuplicado(erro)) return new RegistroDuplicadoError();
  if (ehForeignKey(erro)) return new NaoEncontradoError("Conta ou categoria");
  return erro instanceof Error ? erro : new Error(String(erro));
}

/** DELETE que estourou FK (registro ainda referenciado) → 409 sem code. */
export function erroDeExclusao(erro: unknown, recurso: string): Error {
  if (ehForeignKey(erro)) {
    return new ConflitoDeEstadoError(`${recurso} em uso — exclua os lançamentos vinculados primeiro`);
  }
  return erro instanceof Error ? erro : new Error(String(erro));
}
