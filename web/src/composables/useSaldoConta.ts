/**
 * Helpers puros de ajuste de saldo de conta em centavos inteiros (INV-A.4).
 *
 * No domínio, o saldo disponível é derivado:
 *   `saldoDisponivel = saldoInicial + movimentacoesPagas`
 * Logo, para atingir um `saldoAtualDesejado` sem alterar lançamentos passados:
 *   `novoSaldoInicial = saldoAtualDesejado - (saldoDisponivelAtual - saldoInicialAtual)`
 */
const FORMATO_INTEIRO_BR = new Intl.NumberFormat("pt-BR");

/** Formata centavos inteiros para edição em input pt-BR (ex.: `-50025` → `"-500,25"`). */
export function formatarCentavosParaInput(centavos: number): string {
  const negativo = centavos < 0;
  const absoluto = Math.abs(centavos);
  const reais = Math.trunc(absoluto / 100);
  const fracao = String(absoluto % 100).padStart(2, "0");
  return `${negativo ? "-" : ""}${FORMATO_INTEIRO_BR.format(reais)},${fracao}`;
}

/**
 * Calcula o novo `saldoInicialCents` necessário para que o saldo disponível
 * atual passe a ser `saldoAtualDesejadoCents`, preservando lançamentos passados.
 */
export function calcularSaldoInicialParaSaldoAtual(
  saldoInicialAtualCents: number,
  saldoDisponivelAtualCents: number,
  saldoAtualDesejadoCents: number,
): number {
  const movimentacoesPagasCents = saldoDisponivelAtualCents - saldoInicialAtualCents;
  return saldoAtualDesejadoCents - movimentacoesPagasCents;
}

/**
 * Projeta qual será o saldo disponível resultante caso o saldo inicial seja
 * alterado para `novoSaldoInicialCents`.
 */
export function calcularSaldoAtualParaSaldoInicial(
  saldoInicialAtualCents: number,
  saldoDisponivelAtualCents: number,
  novoSaldoInicialCents: number,
): number {
  const movimentacoesPagasCents = saldoDisponivelAtualCents - saldoInicialAtualCents;
  return novoSaldoInicialCents + movimentacoesPagasCents;
}
