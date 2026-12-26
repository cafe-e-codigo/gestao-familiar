import type {
  AtivoCarteiraDTO,
  AtualizarAtivo,
  ClasseAtivoContrato,
  CriarAtivo,
  CriarOperacao,
  IndexadorAtivoContrato,
  JanelaRiscoContrato,
  ListaOperacoes,
  ListaOperacoesQuery,
  MoedaAtivoContrato,
  OperacaoInvestimentoDTO,
  PosicaoAtivoDTO,
  RelatorioRisco,
  ResultadoSincronizacao,
  ResumoCarteira,
  TipoOperacaoInvestimentoContrato,
} from "orcamento-familiar-contracts";
import { consulta, requisitar } from "../http";

export type {
  AtivoCarteiraDTO,
  AtualizarAtivo,
  ClasseAtivoContrato,
  CriarAtivo,
  CriarOperacao,
  IndexadorAtivoContrato,
  JanelaRiscoContrato,
  ListaOperacoes,
  ListaOperacoesQuery,
  MoedaAtivoContrato,
  OperacaoInvestimentoDTO,
  PosicaoAtivoDTO,
  RelatorioRisco,
  ResultadoSincronizacao,
  ResumoCarteira,
  TipoOperacaoInvestimentoContrato,
};

export type ParametrosListaOperacoes = Partial<ListaOperacoesQuery>;

export const investimentos = {
  carteira: () => requisitar<ResumoCarteira>("/api/investimentos/carteira"),

  risco: (janela: JanelaRiscoContrato = "12m") =>
    requisitar<RelatorioRisco>(`/api/investimentos/risco${consulta({ janela })}`),

  criarAtivo: (corpo: CriarAtivo) =>
    requisitar<AtivoCarteiraDTO>("/api/investimentos/ativos", {
      metodo: "POST",
      corpo,
    }),

  atualizarAtivo: (id: number, corpo: AtualizarAtivo) =>
    requisitar<AtivoCarteiraDTO>(`/api/investimentos/ativos/${id}`, {
      metodo: "PUT",
      corpo,
    }),

  excluirAtivo: (id: number) =>
    requisitar<void>(`/api/investimentos/ativos/${id}`, {
      metodo: "DELETE",
    }),

  listarOperacoes: (parametros: ParametrosListaOperacoes = {}) =>
    requisitar<ListaOperacoes>(
      `/api/investimentos/operacoes${consulta({
        page: parametros.page,
        pageSize: parametros.pageSize,
        order: parametros.order,
        ativoId: parametros.ativoId,
        tipo: parametros.tipo,
        dataInicio: parametros.dataInicio,
        dataFim: parametros.dataFim,
      })}`,
    ),

  criarOperacao: (corpo: CriarOperacao) =>
    requisitar<OperacaoInvestimentoDTO>("/api/investimentos/operacoes", {
      metodo: "POST",
      corpo,
    }),

  excluirOperacao: (id: number) =>
    requisitar<void>(`/api/investimentos/operacoes/${id}`, {
      metodo: "DELETE",
    }),

  sincronizar: () =>
    requisitar<ResultadoSincronizacao>("/api/investimentos/sincronizar", {
      metodo: "POST",
      tempoLimiteMs: 45_000,
    }),
};
