import type {
  AtualizarCartao,
  Cartao,
  ConfirmarImportacao,
  CriarCartao,
  FaturaResumo,
  ListaCartoes,
  PagarFatura,
  PreviaImportacaoResposta,
  ResultadoImportacao,
} from "@orcamento-familiar/contracts";
import { consulta, requisitar, requisitarMultipart } from "../http";

export type ItemCartao = Cartao;
export type EntradaCartao = CriarCartao;
export type EdicaoCartao = AtualizarCartao;

export const cartoes = {
  listar: (opcoes: { page?: number; pageSize?: number } = {}) =>
    requisitar<ListaCartoes>(`/api/cartoes${consulta(opcoes)}`),

  criar: (entrada: CriarCartao) =>
    requisitar<Cartao>("/api/cartoes", { metodo: "POST", corpo: entrada }),

  atualizar: (id: number, entrada: AtualizarCartao) =>
    requisitar<Cartao>(`/api/cartoes/${id}`, { metodo: "PUT", corpo: entrada }),

  excluir: (id: number) =>
    requisitar<void>(`/api/cartoes/${id}`, { metodo: "DELETE" }),

  fatura: (id: number, m?: string) =>
    requisitar<FaturaResumo>(`/api/cartoes/${id}/fatura${consulta({ m })}`),

  pagarFatura: (id: number, m: string, corpo: PagarFatura = {}) =>
    requisitar<FaturaResumo>(`/api/cartoes/${id}/faturas/${m}/pagar`, {
      metodo: "POST",
      corpo,
    }),

  desfazerPagamentoFatura: (id: number, m: string) =>
    requisitar<FaturaResumo>(`/api/cartoes/${id}/faturas/${m}/desfazer-pagamento`, {
      metodo: "POST",
    }),

  previaImportacao: (
    id: number,
    dados: {
      arquivo: File;
      competencia: string;
      senhaPdf?: string;
      aba?: string;
      colunaData?: string;
      colunaDescricao?: string;
      colunaValor?: string;
      colunaParcela?: string;
      colunaTipoCartao?: string;
      colunaNumCartao?: string;
    },
  ) => {
    const formData = new FormData();
    formData.append("arquivo", dados.arquivo);
    formData.append("competencia", dados.competencia);
    if (dados.senhaPdf) formData.append("senhaPdf", dados.senhaPdf);
    if (dados.aba) formData.append("aba", dados.aba);
    if (dados.colunaData) formData.append("colunaData", dados.colunaData);
    if (dados.colunaDescricao) formData.append("colunaDescricao", dados.colunaDescricao);
    if (dados.colunaValor) formData.append("colunaValor", dados.colunaValor);
    if (dados.colunaParcela) formData.append("colunaParcela", dados.colunaParcela);
    if (dados.colunaTipoCartao) formData.append("colunaTipoCartao", dados.colunaTipoCartao);
    if (dados.colunaNumCartao) formData.append("colunaNumCartao", dados.colunaNumCartao);
    return requisitarMultipart<PreviaImportacaoResposta>(
      `/api/cartoes/${id}/importacoes/previa`,
      formData,
    );
  },

  confirmarImportacao: (id: number, entrada: ConfirmarImportacao) =>
    requisitar<ResultadoImportacao>(`/api/cartoes/${id}/importacoes/confirmar`, {
      metodo: "POST",
      corpo: entrada,
    }),
};
