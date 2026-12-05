/**
 * Utilitários puros para resumo de parcelamentos da fatura atual
 * e projeção sob demanda das parcelas futuras comprometidas.
 */

export interface ItemParcelavel {
  id: number;
  descricao: string;
  valorCents: number;
  parcelaAtual: number | null;
  parcelaTotal: number | null;
}

export interface ResumoParcelamentoFatura {
  qtdParcelados: number;
  totalParceladosCents: number;
  qtdAVista: number;
  totalAVistaCents: number;
}

export interface ItemParcelaFutura {
  id: number;
  descricao: string;
  valorCents: number;
  parcelaFutura: number;
  parcelaTotal: number;
}

export interface ProjecaoMesFatura {
  competencia: string;
  totalCents: number;
  qtdParcelas: number;
  itens: ItemParcelaFutura[];
}

export function ehParcelado(item: Pick<ItemParcelavel, "parcelaAtual" | "parcelaTotal">): boolean {
  return item.parcelaAtual !== null && item.parcelaTotal !== null && item.parcelaTotal > 1;
}

export function resumirParcelamentoFatura(itens: ItemParcelavel[]): ResumoParcelamentoFatura {
  let qtdParcelados = 0;
  let totalParceladosCents = 0;
  let qtdAVista = 0;
  let totalAVistaCents = 0;

  for (const item of itens) {
    if (ehParcelado(item)) {
      qtdParcelados += 1;
      totalParceladosCents += item.valorCents;
    } else {
      qtdAVista += 1;
      totalAVistaCents += item.valorCents;
    }
  }

  return {
    qtdParcelados,
    totalParceladosCents,
    qtdAVista,
    totalAVistaCents,
  };
}

export function somarMesesCompetencia(competencia: string, meses: number): string {
  const [anoStr, mesStr] = competencia.split("-");
  const totalMeses = Number(anoStr) * 12 + (Number(mesStr) - 1) + meses;
  const ano = Math.floor(totalMeses / 12);
  const mes = (totalMeses % 12) + 1;
  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}`;
}

export function projetarParcelasFuturas(
  competenciaAtual: string,
  itens: ItemParcelavel[],
): ProjecaoMesFatura[] {
  const porMes = new Map<string, ProjecaoMesFatura>();

  for (const item of itens) {
    if (
      item.parcelaAtual === null ||
      item.parcelaTotal === null ||
      item.parcelaAtual >= item.parcelaTotal
    ) {
      continue;
    }

    const restantes = item.parcelaTotal - item.parcelaAtual;
    for (let offset = 1; offset <= restantes; offset += 1) {
      const competencia = somarMesesCompetencia(competenciaAtual, offset);
      let grupo = porMes.get(competencia);
      if (!grupo) {
        grupo = {
          competencia,
          totalCents: 0,
          qtdParcelas: 0,
          itens: [],
        };
        porMes.set(competencia, grupo);
      }
      grupo.totalCents += item.valorCents;
      grupo.qtdParcelas += 1;
      grupo.itens.push({
        id: item.id,
        descricao: item.descricao,
        valorCents: item.valorCents,
        parcelaFutura: item.parcelaAtual + offset,
        parcelaTotal: item.parcelaTotal,
      });
    }
  }

  return [...porMes.values()].sort((a, b) => a.competencia.localeCompare(b.competencia));
}
