/**
 * Adaptador HTTP para BCB SGS (séries temporais) e Olinda (PTAX e Boletim Focus).
 * Usa AbortSignal.timeout(8000) e CircuitBreaker.
 */
import type { PontoSerieMercado } from "../../../application/index.js";
import { CircuitBreaker } from "../circuit-breaker.js";

const TIMEOUT_MS = 8000;

export function formatarDataBr(dataIso: string): string {
  const [ano, mes, dia] = dataIso.split("-");
  return `${dia}/${mes}/${ano}`;
}

export function parsearDataBrParaIso(dataBr: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataBr.trim());
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function formatarDataOlinda(dataIso: string): string {
  const [ano, mes, dia] = dataIso.split("-");
  return `${mes}-${dia}-${ano}`;
}

export function parsearSerieBcbSgs(payload: unknown): PontoSerieMercado[] {
  if (!Array.isArray(payload)) return [];
  const pontos: PontoSerieMercado[] = [];
  for (const item of payload) {
    if (typeof item !== "object" || item === null) continue;
    const reg = item as { data?: unknown; valor?: unknown };
    if (typeof reg.data !== "string") continue;
    const dataIso = parsearDataBrParaIso(reg.data);
    if (!dataIso) continue;
    const num =
      typeof reg.valor === "number"
        ? reg.valor
        : Number(String(reg.valor ?? "").replace(",", "."));
    if (!Number.isFinite(num)) continue;
    pontos.push({ data: dataIso, valorNum: num });
  }
  pontos.sort((a, b) => a.data.localeCompare(b.data));
  return pontos;
}

export function parsearOlindaPtax(payload: unknown): PontoSerieMercado[] {
  if (typeof payload !== "object" || payload === null) return [];
  const value = (payload as { value?: unknown }).value;
  if (!Array.isArray(value)) return [];

  const porData = new Map<string, number>();
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const reg = item as {
      cotacaoVenda?: unknown;
      cotacaoCompra?: unknown;
      dataHoraCotacao?: unknown;
    };
    if (typeof reg.dataHoraCotacao !== "string") continue;
    const dataIso = reg.dataHoraCotacao.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) continue;
    const valor = Number(reg.cotacaoVenda ?? reg.cotacaoCompra);
    if (!Number.isFinite(valor) || valor <= 0) continue;
    porData.set(dataIso, valor);
  }

  return [...porData.entries()]
    .map(([data, valorNum]) => ({ data, valorNum }))
    .sort((a, b) => a.data.localeCompare(b.data));
}

export function parsearOlindaFocus(payload: unknown): { selic?: number; ipca?: number } {
  if (typeof payload !== "object" || payload === null) return {};
  const value = (payload as { value?: unknown }).value;
  if (!Array.isArray(value)) return {};

  const resultado: { selic?: number; ipca?: number } = {};
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const reg = item as { Indicador?: unknown; Mediana?: unknown };
    const indicador = String(reg.Indicador ?? "").toUpperCase();
    const mediana = Number(reg.Mediana);
    if (!Number.isFinite(mediana)) continue;
    if (indicador === "SELIC" && resultado.selic === undefined) {
      resultado.selic = mediana;
    } else if (indicador === "IPCA" && resultado.ipca === undefined) {
      resultado.ipca = mediana;
    }
  }
  return resultado;
}

export class BcbSgsOlindaAdapter {
  constructor(
    private readonly breakerSgs = new CircuitBreaker(),
    private readonly breakerOlinda = new CircuitBreaker(),
  ) {}

  async buscarSerieSgs(
    codigoSerie: number,
    dataInicio: string,
    dataFim: string,
  ): Promise<PontoSerieMercado[]> {
    this.breakerSgs.antesDeExecutar();
    const url =
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigoSerie}/dados` +
      `?formato=json&dataInicial=${formatarDataBr(dataInicio)}&dataFinal=${formatarDataBr(dataFim)}`;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        this.breakerSgs.registrarFalha();
        throw new Error(`BCB SGS ${codigoSerie} respondeu HTTP ${res.status}`);
      }
      const dados = (await res.json()) as unknown;
      this.breakerSgs.registrarSucesso();
      return parsearSerieBcbSgs(dados);
    } catch (erro) {
      this.breakerSgs.registrarFalha();
      throw erro;
    }
  }

  async buscarCdi(dataInicio: string, dataFim: string): Promise<PontoSerieMercado[]> {
    return this.buscarSerieSgs(12, dataInicio, dataFim);
  }

  async buscarSelicDiaria(dataInicio: string, dataFim: string): Promise<PontoSerieMercado[]> {
    return this.buscarSerieSgs(11, dataInicio, dataFim);
  }

  async buscarSelicMeta(dataInicio: string, dataFim: string): Promise<PontoSerieMercado[]> {
    return this.buscarSerieSgs(432, dataInicio, dataFim);
  }

  async buscarIpcaMensal(dataInicio: string, dataFim: string): Promise<PontoSerieMercado[]> {
    return this.buscarSerieSgs(433, dataInicio, dataFim);
  }

  /** IGP-M mensal (variação % do mês) — BCB SGS série 189. */
  async buscarIgpmMensal(dataInicio: string, dataFim: string): Promise<PontoSerieMercado[]> {
    return this.buscarSerieSgs(189, dataInicio, dataFim);
  }

  async buscarPtax(dataInicio: string, dataFim: string): Promise<PontoSerieMercado[]> {
    this.breakerOlinda.antesDeExecutar();
    const url =
      `https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/` +
      `CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)` +
      `?@dataInicial='${formatarDataOlinda(dataInicio)}'&@dataFinalCotacao='${formatarDataOlinda(dataFim)}'` +
      `&$format=json&$select=cotacaoVenda,cotacaoCompra,dataHoraCotacao`;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        this.breakerOlinda.registrarFalha();
        throw new Error(`Olinda PTAX respondeu HTTP ${res.status}`);
      }
      const dados = (await res.json()) as unknown;
      this.breakerOlinda.registrarSucesso();
      return parsearOlindaPtax(dados);
    } catch (erro) {
      this.breakerOlinda.registrarFalha();
      throw erro;
    }
  }

  async buscarFocusAnual(): Promise<{ selic?: number; ipca?: number }> {
    this.breakerOlinda.antesDeExecutar();
    const url =
      `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/` +
      `ExpectativasMercadoAnuais?$filter=Indicador%20eq%20'Selic'%20or%20Indicador%20eq%20'IPCA'` +
      `&$top=10&$orderby=Data%20desc&$format=json`;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        this.breakerOlinda.registrarFalha();
        throw new Error(`Olinda Focus respondeu HTTP ${res.status}`);
      }
      const dados = (await res.json()) as unknown;
      this.breakerOlinda.registrarSucesso();
      return parsearOlindaFocus(dados);
    } catch (erro) {
      this.breakerOlinda.registrarFalha();
      throw erro;
    }
  }
}
