import type { RadarResposta } from "orcamento-familiar-contracts";

export interface EntradaSugestoesAssistente {
  rota: string;
  competencia: string;
  radar: RadarResposta | null;
}

function formatarCompetencia(competencia: string): string {
  const partes = /^(\d{4})-(\d{2})/.exec(competencia);
  return partes ? `${partes[2]}/${partes[1]}` : competencia;
}

/**
 * Sugestões dinâmicas usando SOMENTE tools existentes (resumo, lançamentos,
 * contas, categorias, cartões, fatura e radar). Nunca sugere investimentos ou
 * comandos de voz inexistentes; sempre referencia a competência atual.
 */
export function obterSugestoesAssistente({
  rota,
  competencia,
  radar,
}: EntradaSugestoesAssistente): string[] {
  const comp = formatarCompetencia(competencia);
  const sugestoes: string[] = [];
  const push = (texto: string) => {
    if (!sugestoes.includes(texto)) sugestoes.push(texto);
  };

  const atrasados = radar?.atrasados ?? [];
  const vencendo = radar?.vencendoEm7Dias ?? [];
  const faturas = radar?.faturasFechadasNaoPagas ?? [];
  const importacoes = radar?.importacoesFaltantes ?? [];

  if (rota === "/cartoes") {
    const faturaPendente = faturas[0];
    if (faturaPendente) {
      push(
        `Pagar fatura fechada de ${faturaPendente.cartaoNome} (${formatarCompetencia(
          faturaPendente.competencia,
        )})`,
      );
    }
    push(`Quais faturas dos cartões estão em aberto em ${comp}?`);
    push("Qual o limite disponível dos cartões?");
    if (importacoes.some((item) => item.origemTipo === "cartao")) {
      push("Quais faturas ainda faltam importar?");
    }
  } else if (rota === "/contas" || /^\/contas\/\d+\/extrato$/.test(rota)) {
    push(`Qual o saldo das contas em ${comp}?`);
    push(`Quais lançamentos estão pendentes em ${comp}?`);
    if (atrasados.length > 0) push("Quais lançamentos estão atrasados?");
    else push(`Contas a vencer em ${comp}`);
  } else if (rota === "/lancamentos") {
    push(`Lançamentos pendentes de ${comp}`);
    push(`Lançamentos pagos de ${comp}`);
    if (atrasados.length > 0) push("Quais lançamentos estão atrasados?");
    else push(`Resumo de ${comp}`);
  } else if (rota === "/categorias") {
    push(`Quais categorias têm mais gastos em ${comp}?`);
    push(`Lançamentos de ${comp} por categoria`);
    push(`Resumo de ${comp}`);
  } else if (rota === "/investimentos") {
    push(`Resumo financeiro de ${comp}`);
    push(`Qual o saldo das contas em ${comp}?`);
    push(`Contas a vencer em ${comp}`);
  } else {
    push(`Resumo de ${comp}`);
    if (atrasados.length > 0) push("Quais lançamentos estão atrasados?");
    else if (vencendo.length > 0) push("O que vence nos próximos 7 dias?");
    else push("Contas a vencer");
    if (faturas.length > 0) push("Quais faturas fechadas estão sem pagamento?");
    else push("Existem faturas abertas?");
  }

  return sugestoes.slice(0, 3);
}
