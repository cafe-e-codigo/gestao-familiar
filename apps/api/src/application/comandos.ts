/**
 * Comandos — DTO válido de `contracts/` convertido em tipo TS puro e imutável
 * na borda HTTP (SPEC-TECH II §5.1-2). A entidade nunca vira pela rota e o
 * DTO não chega no domínio; `ownerId` é derivado da sessão no caso de uso
 * (§5.6 — nunca do corpo do request).
 */
import type { BandeiraCartao, TipoConta, TipoLancamento } from "../domain/index.js";

export interface CriarContaCmd {
  readonly nome: string;
  readonly tipo: TipoConta;
  readonly saldoInicialCents: number;
  readonly principal?: boolean;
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

export type RepeticaoLancamento = "unico" | "recorrente" | "parcelado";
export type ModoValorParcelado = "total" | "parcela";
export type EscopoSerie = "unico" | "proximos";

export interface RegistrarLancamentoCmd {
  readonly contaId: number;
  readonly categoriaId: number;
  readonly tipo: TipoLancamento;
  readonly descricao: string;
  readonly valorCents: number;
  readonly data: string;
  readonly dataVencimento?: string;
  readonly contaDestinoId: number | null;
  readonly jaPago?: boolean;
  readonly repeticao?: RepeticaoLancamento;
  readonly quantidadeRepeticoes?: number;
  readonly modoValorParcelado?: ModoValorParcelado;
}

export interface ListarLancamentosCmd {
  readonly page: number;
  readonly pageSize: number;
  readonly ordem: "data_asc" | "data_desc";
  readonly status?: "pago" | "pendente";
  readonly tipo?: TipoLancamento;
  readonly m?: string;
  readonly contaId?: number;
  readonly incluirItensCartao?: boolean;
}

export interface PrimeiroAcessoCmd {
  readonly senha: string;
}

export interface LoginCmd {
  readonly usuario: string;
  readonly senha: string;
}

export interface CriarCartaoCmd {
  readonly nome: string;
  readonly bandeira: BandeiraCartao;
  readonly ultimosDigitos: string;
  readonly limiteCents: number;
  readonly diaFechamento: number;
  readonly contaPagamentoId: number;
}

export interface AtualizarCartaoCmd extends CriarCartaoCmd {
  readonly id: number;
}

export interface ConfirmarImportacaoCmd {
  readonly arquivoHash: string;
  readonly arquivoNome: string;
  readonly fonte: "pdf" | "xlsx" | "csv";
  readonly competencia: string;
  readonly dataVencimento: string;
  readonly itens: ReadonlyArray<{
    readonly chaveDedup: string;
    readonly data: string;
    readonly descricao: string;
    readonly valorCents: number;
    readonly categoriaId: number;
    readonly parcelaAtual?: number | null;
    readonly parcelaTotal?: number | null;
    readonly cartaoTipo?: string | null;
    readonly cartaoFinal?: string | null;
  }>;
}

export type StatusExtrato = "todos" | "pago" | "pendente";
export type FormatoExportacaoExtrato = "ofx" | "xlsx" | "csv" | "pdf";

export interface ExtratoContaCmd {
  readonly contaId: number;
  readonly m?: string;
  readonly dataInicio?: string;
  readonly dataFim?: string;
  readonly status?: StatusExtrato;
  readonly tipo?: TipoLancamento;
}

export interface ConfirmarImportacaoExtratoCmd {
  readonly arquivoHash: string;
  readonly arquivoNome: string;
  readonly fonte: "ofx" | "csv" | "xlsx";
  readonly jaPago: boolean;
  readonly itens: ReadonlyArray<{
    readonly chaveDedup: string;
    readonly data: string;
    readonly tipo: "entrada" | "saida";
    readonly descricao: string;
    readonly valorCents: number;
    readonly categoriaId: number;
    readonly conciliarComId?: number;
  }>;
}
