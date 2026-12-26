/**
 * INV-A.4 (SPEC-UI §4.4): TODO dado/tempo passa por aqui.
 *
 * - `data: 'YYYY-MM-DD'` é dia de calendário SEM fuso → nunca `new Date(...)`
 *   + format local (deslizaria o dia em -03:00). Quebra manual `dd/mm/aaaa`.
 * - Timestamps ISO `...Z` → exibição com `timeZone:'UTC'` (§4.4-3).
 * - "Hoje"/competência resolvidos no cliente ANTES de chamar a API (§5.4).
 */
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

const FORMATO_EXTERNO = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

const FORMATO_TIMESTAMP_UTC = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function useDate() {
  const ehDataCalendario = (valor: unknown): valor is string =>
    typeof valor === "string" && RE_DATA.test(valor);

  /** 'YYYY-MM-DD' → 'dd/mm/aaaa' (string pura, sem fuso). */
  const formatarBR = (data: string | null | undefined): string => {
    if (!ehDataCalendario(data)) return "";
    return `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;
  };

  /** Data local do navegador em 'YYYY-MM-DD' — default do campo Data (SPEC-PROD §3-2). */
  const hojeCalendario = (): string => {
    const agora = new Date();
    const ano = String(agora.getFullYear()).padStart(4, "0");
    const mes = String(agora.getMonth() + 1).padStart(2, "0");
    const dia = String(agora.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
  };

  /** Comparação lexicográfica vale para 'YYYY-MM-DD' — sem Date, sem fuso. */
  const comparar = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

  const estaAtrasado = (data: string, status: "pago" | "pendente"): boolean =>
    status === "pendente" && ehDataCalendario(data) && comparar(data, hojeCalendario()) < 0;

  /**
   * 'YYYY-MM' (competência) → 'mm/aaaa' — exibição de `atrasadosGlobais.desde`.
   *
   * Aceita também 'YYYY-MM-DD': o back hoje devolve `MIN(data)` como data
   * cheia, enquanto o contrato (`contracts/src/relatorios.ts`) publica `desde`
   * como `YYYY-MM` (SPEC-PROD R1a: linha "R$ X atrasados desde YYYY-MM").
   * Violação de contrato reportada ao dono do back; a leitura aqui fica
   * tolerante para a linha R1a não sair com a data vazia.
   */
  const formatarCompetenciaBR = (competencia: string): string => {
    const m = /^(\d{4})-(\d{2})(?:-|$)/.exec(competencia);
    if (!m) return "";
    return `${m[2]}/${m[1]}`;
  };

  /** Saudação do header (SPEC-UI §2.2): "quarta-feira, 28 de agosto". */
  const dataPorExtenso = (): string => FORMATO_EXTERNO.format(new Date());

  /** `criado_em`/`pago_em` (ISO-8601 UTC) — nunca filtram competência (§4.4-3). */
  const formatarTimestampUTC = (iso: string | null | undefined): string => {
    if (!iso) return "";
    try {
      return FORMATO_TIMESTAMP_UTC.format(new Date(iso));
    } catch {
      return "";
    }
  };

  return {
    formatarBR,
    formatarCompetenciaBR,
    hojeCalendario,
    comparar,
    estaAtrasado,
    dataPorExtenso,
    formatarTimestampUTC,
  };
}
