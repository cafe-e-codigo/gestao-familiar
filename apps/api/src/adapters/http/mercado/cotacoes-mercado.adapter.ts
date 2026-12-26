/**
 * Adaptador HTTP para cotações de mercado:
 * - Yahoo Finance v8 Chart (ações/FIIs/ETFs/BDRs `.SA`, Ibovespa `^BVSP`, cripto `BTC-BRL`, exterior)
 * - Fallback opcional Brapi (`BRAPI_TOKEN`)
 * - BrasilAPI (`/api/taxas/v1`)
 */
import type { ClasseAtivo, PontoSerieMercado } from "../../../application/index.js";
import { CircuitBreaker } from "../circuit-breaker.js";

const TIMEOUT_MS = 8000;

export interface ResultadoYahooChart {
  precoCentavos: number | null;
  cotacaoAtualizadaEm: string | null;
  historico: PontoSerieMercado[];
}

export function resolverSimboloYahoo(codigo: string, classe: ClasseAtivo | "IBOV"): string {
  const limpo = codigo.trim().toUpperCase();
  if (classe === "IBOV" || limpo === "IBOV" || limpo === "^BVSP") {
    return "^BVSP";
  }
  if (classe === "cripto") {
    return limpo.includes("-") ? limpo : `${limpo}-BRL`;
  }
  if (classe === "exterior") {
    return limpo;
  }
  if (limpo.endsWith(".SA")) {
    return limpo;
  }
  return `${limpo}.SA`;
}

export function parsearYahooChart(payload: unknown): ResultadoYahooChart {
  if (typeof payload !== "object" || payload === null) {
    return { precoCentavos: null, cotacaoAtualizadaEm: null, historico: [] };
  }

  const chart = (payload as { chart?: { result?: unknown[] } }).chart;
  const result = Array.isArray(chart?.result) ? chart.result[0] : undefined;
  if (typeof result !== "object" || result === null) {
    return { precoCentavos: null, cotacaoAtualizadaEm: null, historico: [] };
  }

  const item = result as {
    meta?: { regularMarketPrice?: unknown; regularMarketTime?: unknown };
    timestamp?: unknown[];
    indicators?: { quote?: Array<{ close?: unknown[] }> };
  };

  const precoNum = Number(item.meta?.regularMarketPrice);
  const precoCentavos =
    Number.isFinite(precoNum) && precoNum >= 0 ? Math.round(precoNum * 100) : null;

  const timeNum = Number(item.meta?.regularMarketTime);
  const cotacaoAtualizadaEm =
    Number.isFinite(timeNum) && timeNum > 0
      ? new Date(timeNum * 1000).toISOString()
      : null;

  const timestamps = Array.isArray(item.timestamp) ? item.timestamp : [];
  const closes = Array.isArray(item.indicators?.quote?.[0]?.close)
    ? item.indicators.quote[0].close
    : [];

  const porData = new Map<string, number>();
  const len = Math.min(timestamps.length, closes.length);
  for (let i = 0; i < len; i++) {
    const ts = Number(timestamps[i]);
    const close = Number(closes[i]);
    if (!Number.isFinite(ts) || ts <= 0) continue;
    if (!Number.isFinite(close) || close <= 0) continue;
    const data = new Date(ts * 1000).toISOString().slice(0, 10);
    porData.set(data, close);
  }

  const historico = [...porData.entries()]
    .map(([data, valorNum]) => ({ data, valorNum }))
    .sort((a, b) => a.data.localeCompare(b.data));

  return { precoCentavos, cotacaoAtualizadaEm, historico };
}

export class CotacoesMercadoAdapter {
  constructor(
    private readonly breakerYahoo = new CircuitBreaker(),
    private readonly breakerBrapi = new CircuitBreaker(),
    private readonly breakerBrasilApi = new CircuitBreaker(),
  ) {}

  async buscarYahoo(simbolo: string): Promise<ResultadoYahooChart> {
    this.breakerYahoo.antesDeExecutar();
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(simbolo)}?range=2y&interval=1d`;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          Accept: "application/json",
          "User-Agent": "orcamento-familiar/1.0",
        },
      });
      if (!res.ok) {
        this.breakerYahoo.registrarFalha();
        throw new Error(`Yahoo Finance (${simbolo}) respondeu HTTP ${res.status}`);
      }
      const dados = (await res.json()) as unknown;
      this.breakerYahoo.registrarSucesso();
      return parsearYahooChart(dados);
    } catch (erro) {
      this.breakerYahoo.registrarFalha();
      throw erro;
    }
  }

  async buscarBrapi(
    codigo: string,
    token: string,
  ): Promise<{ precoCentavos: number | null; cotacaoAtualizadaEm: string | null }> {
    this.breakerBrapi.antesDeExecutar();
    const url = `https://brapi.dev/api/quote/${encodeURIComponent(codigo)}?token=${encodeURIComponent(token)}`;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        this.breakerBrapi.registrarFalha();
        throw new Error(`Brapi (${codigo}) respondeu HTTP ${res.status}`);
      }
      const dados = (await res.json()) as {
        results?: Array<{ regularMarketPrice?: unknown; regularMarketTime?: unknown }>;
      };
      this.breakerBrapi.registrarSucesso();
      const primeiro = Array.isArray(dados.results) ? dados.results[0] : undefined;
      const preco = Number(primeiro?.regularMarketPrice);
      const precoCentavos =
        Number.isFinite(preco) && preco >= 0 ? Math.round(preco * 100) : null;
      const cotacaoAtualizadaEm =
        typeof primeiro?.regularMarketTime === "string"
          ? primeiro.regularMarketTime
          : null;
      return { precoCentavos, cotacaoAtualizadaEm };
    } catch (erro) {
      this.breakerBrapi.registrarFalha();
      throw erro;
    }
  }

  async buscarTaxasBrasilApi(): Promise<{ cdi?: number; selic?: number; ipca?: number }> {
    this.breakerBrasilApi.antesDeExecutar();
    const url = "https://brasilapi.com.br/api/taxas/v1";
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        this.breakerBrasilApi.registrarFalha();
        throw new Error(`BrasilAPI respondeu HTTP ${res.status}`);
      }
      const dados = (await res.json()) as Array<{ nome?: string; valor?: number }>;
      this.breakerBrasilApi.registrarSucesso();
      const taxas: { cdi?: number; selic?: number; ipca?: number } = {};
      if (Array.isArray(dados)) {
        for (const item of dados) {
          const nome = String(item.nome ?? "").toUpperCase();
          const valor = Number(item.valor);
          if (!Number.isFinite(valor)) continue;
          if (nome === "CDI") taxas.cdi = valor;
          else if (nome === "SELIC") taxas.selic = valor;
          else if (nome === "IPCA") taxas.ipca = valor;
        }
      }
      return taxas;
    } catch (erro) {
      this.breakerBrasilApi.registrarFalha();
      throw erro;
    }
  }
}
