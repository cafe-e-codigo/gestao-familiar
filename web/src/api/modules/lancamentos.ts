import type {
  AtualizarLancamento,
  CriarLancamento,
  LancamentoLista,
  ListaLancamentos,
  ListaLancamentosQuery,
  TipoLancamento,
} from "@orcamento-familiar/contracts";
import { consulta, requisitar } from "../http";

/** Vocabulário do contrato (SPEC-TECH §5.4) — derivado, nunca reescrito. */
export type OrdemLista = ListaLancamentosQuery["order"];
export type StatusFiltro = NonNullable<ListaLancamentosQuery["status"]>;
export type TipoMovimento = TipoLancamento;

export type ItemLancamento = LancamentoLista;
export type PaginaLancamentos = ListaLancamentos;
export type EntradaLancamento = CriarLancamento;
export type EdicaoLancamento = AtualizarLancamento;

export interface ParametrosListaLancamentos {
  page?: number;
  pageSize?: number;
  status?: StatusFiltro;
  order?: OrdemLista;
}

function montarCaminho(parametros: ParametrosListaLancamentos): string {
  return `/api/lancamentos${consulta({
    page: parametros.page,
    pageSize: parametros.pageSize,
    status: parametros.status,
    order: parametros.order,
  })}`;
}

export const lancamentos = {
  /**
   * P0: a lista NÃO recebe `?m=` (veredito Vision→Lex A3 — SPEC-TECH §5.5);
   * offset `pageSize=100` + `order=data_desc` (§5.4).
   */
  listar: (parametros: ParametrosListaLancamentos = {}) =>
    requisitar<PaginaLancamentos>(montarCaminho(parametros)),

  criar: (corpo: EntradaLancamento) =>
    requisitar<LancamentoLista>("/api/lancamentos", { metodo: "POST", corpo }),

  atualizar: (id: number, corpo: EdicaoLancamento) =>
    requisitar<LancamentoLista>(`/api/lancamentos/${id}`, { metodo: "PUT", corpo }),

  excluir: (id: number) => requisitar<void>(`/api/lancamentos/${id}`, { metodo: "DELETE" }),

  pagar: (id: number) =>
    requisitar<LancamentoLista>(`/api/lancamentos/${id}/pagar`, { metodo: "POST" }),

  desfazerPagamento: (id: number) =>
    requisitar<LancamentoLista>(`/api/lancamentos/${id}/desfazer-pagamento`, {
      metodo: "POST",
    }),
};
