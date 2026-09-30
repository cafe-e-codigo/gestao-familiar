import type {
  AtualizarConta,
  Conta,
  CriarConta,
  ListaContas,
  TipoConta,
} from "@orcamento-familiar/contracts";
import { consulta, requisitar } from "../http";

/** `Conta` do contrato (SPEC-TECH Seção II §8) — alias curto para os componentes. */
export type ItemConta = Conta;
export type EntradaConta = CriarConta;
export type EdicaoConta = AtualizarConta;
export type { TipoConta };

/** Catálogo de contas: `ListaContas` paginado (`page`/`pageSize` — §5.4; teto de pageSize = 100). */
export interface ParametrosListaContas {
  page?: number;
  pageSize?: number;
}

function montarCaminho(parametros: ParametrosListaContas): string {
  return `/api/contas${consulta({ page: parametros.page, pageSize: parametros.pageSize })}`;
}

export const contas = {
  listar: (parametros: ParametrosListaContas = { pageSize: 100 }) =>
    requisitar<ListaContas>(montarCaminho(parametros)),

  criar: (corpo: EntradaConta) => requisitar<Conta>("/api/contas", { metodo: "POST", corpo }),

  atualizar: (id: number, corpo: EdicaoConta) =>
    requisitar<Conta>(`/api/contas/${id}`, { metodo: "PUT", corpo }),

  excluir: (id: number) => requisitar<void>(`/api/contas/${id}`, { metodo: "DELETE" }),
};
