/**
 * Comandos — DTO válido de `contracts/` convertido em tipo TS puro e imutável
 * na borda HTTP (SPEC-TECH II §5.1-2). A entidade nunca vira pela rota e o
 * DTO não chega no domínio; `ownerId` é derivado da sessão no caso de uso
 * (§5.6 — nunca do corpo do request).
 */
import type { TipoConta, TipoLancamento } from "../domain";

export interface CriarContaCmd {
  readonly nome: string;
  readonly tipo: TipoConta;
  readonly saldoInicialCents: number;
}

export interface AtualizarContaCmd extends CriarContaCmd {
  readonly id: number;
}

export interface CriarCategoriaCmd {
  readonly nome: string;
}

export interface AtualizarCategoriaCmd extends CriarCategoriaCmd {
  readonly id: number;
}

export interface RegistrarLancamentoCmd {
  readonly contaId: number;
  readonly categoriaId: number;
  readonly tipo: TipoLancamento;
  readonly descricao: string;
  readonly valorCents: number;
  readonly data: string;
  readonly contaDestinoId: number | null;
}

export interface ListarLancamentosCmd {
  readonly page: number;
  readonly pageSize: number;
  readonly ordem: "data_asc" | "data_desc";
  readonly status?: "pago" | "pendente";
  readonly m?: string;
}

export interface PrimeiroAcessoCmd {
  readonly senha: string;
}

export interface LoginCmd {
  readonly usuario: string;
  readonly senha: string;
}
