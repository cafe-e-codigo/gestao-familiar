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

const FORMATO_MASCARA = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export interface OpcoesParaCentavos {
  permitirZero?: boolean;
  permitirNegativo?: boolean;
}

const RE_BR_AGRUPADO = /^\d{1,3}(\.\d{3})*(,\d{1,2})?$/;
const RE_BR_SIMPLES = /^\d+(,\d{1,2})?$/;
const MAX_DIGITOS_CENTAVOS = 13;

/** Formata centavos inteiros para exibição no input mascarado (`123456 -> "1.234,56"`). */
export function formatarMascaraBRL(centavos: number | null): string {
  if (centavos === null) return "";
  const formatado = FORMATO_MASCARA.format(Math.abs(centavos) / 100);
  return centavos < 0 ? `-${formatado}` : formatado;
}

/**
 * Extrai centavos inteiros apenas dos dígitos digitados/colados (estilo calculadora/PDV).
 * Ignora letras e símbolos; se `permitirNegativo`, preserva sinal `-` inicial.
 */
export function extrairCentavosDeDigitos(
  textoBruto: string,
  opcoes: { permitirNegativo?: boolean } = {},
): number | null {
  const { permitirNegativo = false } = opcoes;
  const negativo = permitirNegativo && textoBruto.trimStart().startsWith("-");
  const digitos = textoBruto.replace(/\D/g, "").slice(0, MAX_DIGITOS_CENTAVOS);
  if (!digitos) return null;
  const magnitude = Number.parseInt(digitos, 10);
  if (!Number.isSafeInteger(magnitude)) return null;
  return negativo && magnitude > 0 ? -magnitude : magnitude;
}

export function useMoney() {
  const formatar = (centavos: number): string => FORMATO_MOEDA.format(centavos / 100);

  const formatarAbsoluto = (centavos: number): string =>
    FORMATO_MOEDA.format(Math.abs(centavos) / 100);

  /** "1.234,56" | "486,3" | "486" → 123456 | 48630 | 48600. Inválido → null. */
  const paraCentavos = (
    texto: string,
    opcoes: OpcoesParaCentavos = {},
  ): number | null => {
    const { permitirZero = false, permitirNegativo = false } = opcoes;
    let limpo = texto.trim().replace(/\s+/g, "");
    if (!limpo) return null;

    let negativo = false;
    if (limpo.startsWith("-")) {
      if (!permitirNegativo) return null;
      negativo = true;
      limpo = limpo.slice(1);
    } else if (limpo.startsWith("+")) {
      return null;
    }

    limpo = limpo.replace(/^r\$/i, "");
    if (!limpo) return null;

    if (!RE_BR_AGRUPADO.test(limpo) && !RE_BR_SIMPLES.test(limpo)) {
      return null;
    }

    const semMilhar = limpo.replace(/\./g, "");
    const [inteiro = "0", fracao = ""] = semMilhar.split(",");
    const magnitude =
      Number.parseInt(inteiro, 10) * 100 +
      Number.parseInt(`${fracao}00`.slice(0, 2), 10);

    const centavos = negativo && magnitude > 0 ? -magnitude : magnitude;
    if (!Number.isSafeInteger(centavos)) return null;
    if (centavos === 0 && !permitirZero) return null;
    if (centavos < 0 && !permitirNegativo) return null;
    return centavos;
  };

  return {
    formatar,
    formatarAbsoluto,
    paraCentavos,
    formatarMascaraBRL,
    extrairCentavosDeDigitos,
  };
}
