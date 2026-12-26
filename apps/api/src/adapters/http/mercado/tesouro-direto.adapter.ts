/**
 * Adaptador HTTP para Tesouro Transparente (precotaxatesourodireto.csv).
 * Consultado apenas quando há ativos `tesouro_direto` na carteira.
 */
import { CircuitBreaker } from "../circuit-breaker.js";

const TIMEOUT_MS = 8000;
const URL_TESOURO_CSV =
  "https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv";

export interface PrecoTesouroDireto {
  dataBase: string;
  precoCentavos: number;
  taxaCompra: number;
  taxaVenda: number;
}

function parsearNumeroBr(valor: string): number {
  const limpo = valor.trim().replace(/\./g, "").replace(",", ".");
  return Number(limpo);
}

function parsearDataBrParaIso(dataBr: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataBr.trim());
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function normalizarChaveTesouro(titulo: string): string {
  return titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export function parsearCsvTesouroDireto(csv: string): Map<string, PrecoTesouroDireto> {
  const linhas = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (linhas.length < 2) return new Map();

  const cabecalho = linhas[0].split(";").map((c) => normalizarChaveTesouro(c));
  const idxTipo = cabecalho.findIndex((c) => c.includes("TIPO TITULO"));
  const idxVenc = cabecalho.findIndex((c) => c.includes("DATA VENCIMENTO"));
  const idxBase = cabecalho.findIndex((c) => c.includes("DATA BASE"));
  const idxTaxaCompra = cabecalho.findIndex((c) => c.includes("TAXA COMPRA"));
  const idxTaxaVenda = cabecalho.findIndex((c) => c.includes("TAXA VENDA"));
  const idxPuBase = cabecalho.findIndex((c) => c.includes("PU BASE"));
  const idxPuVenda = cabecalho.findIndex((c) => c.includes("PU VENDA"));

  if (idxTipo < 0 || idxVenc < 0 || idxBase < 0 || (idxPuBase < 0 && idxPuVenda < 0)) {
    return new Map();
  }

  const mapa = new Map<string, PrecoTesouroDireto>();

  for (let i = 1; i < linhas.length; i++) {
    const cols = linhas[i].split(";");
    const tipo = cols[idxTipo]?.trim();
    const vencIso = parsearDataBrParaIso(cols[idxVenc] ?? "");
    const baseIso = parsearDataBrParaIso(cols[idxBase] ?? "");
    if (!tipo || !vencIso || !baseIso) continue;

    const puStr = (idxPuBase >= 0 ? cols[idxPuBase] : undefined) || cols[idxPuVenda] || "";
    const pu = parsearNumeroBr(puStr);
    if (!Number.isFinite(pu) || pu <= 0) continue;

    const chave = normalizarChaveTesouro(`${tipo} ${vencIso.slice(0, 4)}`);
    const atual = mapa.get(chave);
    if (!atual || baseIso > atual.dataBase) {
      mapa.set(chave, {
        dataBase: baseIso,
        precoCentavos: Math.round(pu * 100),
        taxaCompra: idxTaxaCompra >= 0 ? parsearNumeroBr(cols[idxTaxaCompra] ?? "0") || 0 : 0,
        taxaVenda: idxTaxaVenda >= 0 ? parsearNumeroBr(cols[idxTaxaVenda] ?? "0") || 0 : 0,
      });
    }
  }

  return mapa;
}

export class TesouroDiretoAdapter {
  constructor(private readonly breaker = new CircuitBreaker()) {}

  async buscarPrecos(): Promise<Map<string, PrecoTesouroDireto>> {
    this.breaker.antesDeExecutar();
    try {
      const res = await fetch(URL_TESOURO_CSV, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "text/csv, */*" },
      });
      if (!res.ok) {
        this.breaker.registrarFalha();
        throw new Error(`Tesouro Direto respondeu HTTP ${res.status}`);
      }
      const texto = await res.text();
      this.breaker.registrarSucesso();
      return parsearCsvTesouroDireto(texto);
    } catch (erro) {
      this.breaker.registrarFalha();
      throw erro;
    }
  }
}
