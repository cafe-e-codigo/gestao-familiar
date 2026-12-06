import type { GraficosResumo, Resumo } from "@orcamento-familiar/contracts";
import { consulta, requisitar } from "../http";

/**
 * Resumo de competência: `?m=` é OPCIONAL e `null` = ano/mês corrente
 * (SPEC-TECH §5.5). A competência nunca vem da API sem passar pela store.
 */
export const relatorios = {
  resumo: (m: string | null = null, contaId?: number) =>
    requisitar<Resumo>(`/api/relatorios/resumo${consulta({ m: m ?? undefined, contaId })}`),

  graficos: (m: string | null = null, contaId?: number) =>
    requisitar<GraficosResumo>(`/api/relatorios/graficos${consulta({ m: m ?? undefined, contaId })}`),
};
