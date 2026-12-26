/**
 * Calcula a data de fechamento de uma competência `YYYY-MM`
 * e se a data de hoje (`YYYY-MM-DD`) já ultrapassou o fechamento.
 */
export function calcularCicloFatura(
  competencia: string,
  diaFechamento: number,
  hoje: string,
  dataVencimento?: string | null,
): { dataFechamento: string; fechada: boolean } {
  const [anoStr, mesStr] = competencia.split("-");
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  const ultimoDia = (a: number, m: number): number => new Date(Date.UTC(a, m, 0)).getUTCDate();
  const pad2 = (n: number): string => String(n).padStart(2, "0");

  let anoFech = ano;
  let mesFech = mes;
  const diaVenc = dataVencimento ? Number(dataVencimento.slice(8, 10)) : null;
  if (diaVenc !== null && diaFechamento >= diaVenc) {
    if (mes === 1) {
      anoFech = ano - 1;
      mesFech = 12;
    } else {
      mesFech = mes - 1;
    }
  }
  const dataFechamento = `${anoFech}-${pad2(mesFech)}-${pad2(Math.min(diaFechamento, ultimoDia(anoFech, mesFech)))}`;

  return {
    dataFechamento,
    fechada: hoje > dataFechamento,
  };
}

/**
 * Retorna a competência (`YYYY-MM`) da fatura vigente de um cartão na data `hoje`:
 * se o dia atual já ultrapassou `diaFechamento`, a fatura vigente já é a do mês seguinte.
 */
export function competenciaVigenteCartao(hoje: string, diaFechamento: number): string {
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7));
  const dia = Number(hoje.slice(8, 10));
  if (dia > diaFechamento) {
    const proxAno = mes === 12 ? ano + 1 : ano;
    const proxMes = mes === 12 ? 1 : mes + 1;
    return `${String(proxAno).padStart(4, "0")}-${String(proxMes).padStart(2, "0")}`;
  }
  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}`;
}
