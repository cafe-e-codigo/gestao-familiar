import type { ContextoAssistente } from "orcamento-familiar-contracts";
import { ehCompetenciaValida } from "@/stores/competencia";

function inteiroPositivo(bruto: string | null | undefined): number | null {
  if (!bruto) return null;
  const valor = Number(bruto);
  return Number.isInteger(valor) && valor > 0 ? valor : null;
}

/**
 * Monta o contexto auxiliar enviado ao assistente a partir da rota atual.
 * `rota`/`competencia` sempre presentes; `contaId` no extrato e `cartaoId`
 * quando `/cartoes` tem cartão selecionado via `?cartao=` (ou legado `?cartaoId=`).
 */
export function montarContextoAssistente(
  pathname: string,
  search: string,
  competencia: string,
): ContextoAssistente {
  const contexto: ContextoAssistente = { rota: pathname.slice(0, 200) };
  if (ehCompetenciaValida(competencia)) contexto.competencia = competencia;

  const extrato = /^\/contas\/(\d+)\/extrato$/.exec(pathname);
  if (extrato) {
    const contaId = inteiroPositivo(extrato[1]);
    if (contaId !== null) contexto.contaId = contaId;
  }

  if (pathname === "/cartoes") {
    const parametros = new URLSearchParams(search);
    const cartaoId =
      inteiroPositivo(parametros.get("cartao")) ?? inteiroPositivo(parametros.get("cartaoId"));
    if (cartaoId !== null) contexto.cartaoId = cartaoId;
  }

  return contexto;
}
