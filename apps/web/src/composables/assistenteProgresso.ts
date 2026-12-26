import type { EtapaProgressoAssistente } from "orcamento-familiar-contracts";

const ROTULOS_FERRAMENTA: Record<string, string> = {
  consultar_radar: "Consultando o radar financeiro",
  consultar_resumo: "Consultando o resumo do mês",
  listar_lancamentos: "Consultando lançamentos",
  listar_contas: "Consultando contas",
  listar_categorias: "Consultando categorias",
  listar_cartoes: "Consultando cartões",
  consultar_fatura: "Consultando fatura do cartão",
  criar_lancamento: "Preparando proposta de lançamento",
  pagar_lancamento: "Preparando proposta de pagamento",
  pagar_fatura: "Preparando proposta de pagamento de fatura",
  buscar_capacidades: "Consultando capacidades do sistema",
  consultar_carteira_investimentos: "Consultando carteira de investimentos",
  consultar_risco_carteira: "Analisando risco da carteira",
  consultar_indicadores_mercado: "Consultando indicadores de mercado",
  consultar_graficos: "Consultando gráficos financeiros",
  consultar_extrato_conta: "Consultando extrato da conta",
};

/** Texto amigável e determinístico para o progresso real recebido do stream. */
export function descreverProgressoAssistente(
  etapa: EtapaProgressoAssistente,
  detalhe?: string | null,
): string {
  const detalheLimpo = detalhe?.trim() ?? "";
  if (etapa === "consultando_dados") {
    return detalheLimpo || "Consultando dados financeiros";
  }
  if (etapa === "executando_ferramenta") {
    if (detalheLimpo && ROTULOS_FERRAMENTA[detalheLimpo]) {
      return ROTULOS_FERRAMENTA[detalheLimpo]!;
    }
    if (detalheLimpo) return `Consultando ${detalheLimpo.replace(/_/g, " ")}`;
    return "Consultando dados";
  }
  return detalheLimpo || "Montando resposta";
}
