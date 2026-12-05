import type {
  AtualizarConta,
  ConfirmarImportacaoExtrato,
  Conta,
  CriarConta,
  ExtratoConta,
  FormatoExportacaoExtrato,
  ListaContas,
  MovimentoExtrato,
  PreviaImportacaoExtrato,
  ResultadoImportacaoExtrato,
  StatusExtrato,
  TipoConta,
  TipoLancamento,
} from "@orcamento-familiar/contracts";
import { ErroApi, consulta, requisitar } from "../http";

/** `Conta` do contrato (SPEC-TECH Seção II §8) — alias curto para os componentes. */
export type ItemConta = Conta;
export type EntradaConta = CriarConta;
export type EdicaoConta = AtualizarConta;
export type ExtratoContaDto = ExtratoConta;
export type MovimentoExtratoDto = MovimentoExtrato;
export type { FormatoExportacaoExtrato, StatusExtrato, TipoConta, TipoLancamento };

/** Catálogo de contas: `ListaContas` paginado (`page`/`pageSize` — §5.4; teto de pageSize = 100). */
export interface ParametrosListaContas {
  page?: number;
  pageSize?: number;
}

export interface ParametrosExtratoConta {
  m?: string;
  dataInicio?: string;
  dataFim?: string;
  status?: StatusExtrato;
  tipo?: TipoLancamento;
}

function montarCaminho(parametros: ParametrosListaContas): string {
  return `/api/contas${consulta({ page: parametros.page, pageSize: parametros.pageSize })}`;
}

function montarConsultaExtrato(parametros: ParametrosExtratoConta): Record<string, string | undefined> {
  return {
    m: parametros.m,
    dataInicio: parametros.dataInicio,
    dataFim: parametros.dataFim,
    status: parametros.status,
    tipo: parametros.tipo,
  };
}

function extrairNomeArquivo(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename="([^"]+)"/i.exec(header);
  return match?.[1] ?? fallback;
}

export const contas = {
  listar: (parametros: ParametrosListaContas = { pageSize: 100 }) =>
    requisitar<ListaContas>(montarCaminho(parametros)),

  criar: (corpo: EntradaConta) => requisitar<Conta>("/api/contas", { metodo: "POST", corpo }),

  atualizar: (id: number, corpo: EdicaoConta) =>
    requisitar<Conta>(`/api/contas/${id}`, { metodo: "PUT", corpo }),

  excluir: (id: number) => requisitar<void>(`/api/contas/${id}`, { metodo: "DELETE" }),

  extrato: (id: number, parametros: ParametrosExtratoConta = {}) =>
    requisitar<ExtratoConta>(`/api/contas/${id}/extrato${consulta(montarConsultaExtrato(parametros))}`),

  async baixarExtrato(
    id: number,
    parametros: ParametrosExtratoConta,
    formato: FormatoExportacaoExtrato,
  ): Promise<void> {
    const url = `/api/contas/${id}/extrato/exportar${consulta({
      ...montarConsultaExtrato(parametros),
      formato,
    })}`;
    const resposta = await fetch(url, { credentials: "include" });
    if (!resposta.ok) {
      let problema = null;
      try {
        problema = await resposta.json();
      } catch {
        problema = null;
      }
      throw new ErroApi(resposta.status, problema);
    }

    const blob = await resposta.blob();
    const nome = extrairNomeArquivo(
      resposta.headers.get("Content-Disposition"),
      `extrato-conta-${id}.${formato}`,
    );
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = nome;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  },

  async previaImportacaoExtrato(id: number, arquivo: File): Promise<PreviaImportacaoExtrato> {
    const formData = new FormData();
    formData.append("arquivo", arquivo);
    const resposta = await fetch(`/api/contas/${id}/extrato/importacoes/previa`, {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    if (!resposta.ok) {
      let problema = null;
      try {
        problema = await resposta.json();
      } catch {
        problema = null;
      }
      throw new ErroApi(resposta.status, problema);
    }
    return (await resposta.json()) as PreviaImportacaoExtrato;
  },

  confirmarImportacaoExtrato: (id: number, corpo: ConfirmarImportacaoExtrato) =>
    requisitar<ResultadoImportacaoExtrato>(`/api/contas/${id}/extrato/importacoes/confirmar`, {
      metodo: "POST",
      corpo,
    }),
};
