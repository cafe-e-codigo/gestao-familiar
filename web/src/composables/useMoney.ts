/**
 * INV-A.4 (SPEC-UI §1.1 / §4.4): TODO dinheiro passa por aqui.
 *
 * - O contrato trafega centavos inteiros (ADR-03) — aqui só formatação:
 *   `Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})`.
 *   Zero `parseFloat`, zero `toLocaleString`, zero soma em float: a divisão
 *   `centavos / 100` serve só ao formatter, que arredonda para 2 casas.
 * - A digitação vira centavos com matemática de INTEIROS (§4.4-4):
 *   `replace(",", ".")` + `Number()` morreria em "1.234,56"; aqui a string é
 *   decomposta dígito a dígito e nenhum valor monetário passa por float.
 */
const FORMATO_MOEDA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function useMoney() {
  const formatar = (centavos: number): string => FORMATO_MOEDA.format(centavos / 100);

  const formatarAbsoluto = (centavos: number): string =>
    FORMATO_MOEDA.format(Math.abs(centavos) / 100);

  /** "1.234,56" | "486,3" | "486" → 123456 | 48630 | 48600. Inválido → null. */
  const paraCentavos = (texto: string): number | null => {
    const limpo = texto.trim().replace(/\s+/g, "").replace(/^r\$/i, "");
    if (!limpo) return null;

    // R2: valor > 0 — o sinal do lançamento é o TIPO (entrada/saída), não o número.
    if (limpo.startsWith("-") || limpo.startsWith("+")) return null;

    const semMilhar = limpo.replace(/\./g, "");
    const partes = semMilhar.split(",");
    if (partes.length > 2) return null;

    const inteiro = (partes[0] ?? "").replace(/\D/g, "");
    const fracao = (partes[1] ?? "").replace(/\D/g, "");
    if (partes.length === 2 && fracao.length > 2) return null;
    if (!inteiro && !fracao) return null;

    const centavos =
      Number.parseInt(inteiro || "0", 10) * 100 + Number.parseInt(`${fracao}00`.slice(0, 2), 10);

    if (!Number.isSafeInteger(centavos) || centavos <= 0) return null;
    return centavos;
  };

  return { formatar, formatarAbsoluto, paraCentavos };
}
