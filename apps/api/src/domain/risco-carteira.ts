/**
 * Motor de Análise Quantitativa de Riscos da Carteira — TS puro (R1).
 * Calcula volatilidade via matriz de covariância, Sharpe/Sortino sobre CDI,
 * VaR/CVaR (histórico e paramétrico), Max Drawdown, Beta vs IBOV, HHI,
 * exposição FGC, reserva de emergência, choque de juros (+100 bps) e série comparativa.
 */
import type {
  AtivoCarteira,
  PontoSerieMercado,
  PosicaoAtivo,
} from './investimentos.js';
import { listarDiasUteisEntre } from './investimentos.js';

export type JanelaRisco = '6m' | '12m' | '24m';

export const LIMITE_FGC_INSTITUICAO_CENTS = 25_000_000;
export const LIMITE_FGC_GLOBAL_CENTS = 100_000_000;

export interface SeriesMacroRisco {
  cdi: readonly PontoSerieMercado[];
  selic: readonly PontoSerieMercado[];
  ipca: readonly PontoSerieMercado[];
  igpm: readonly PontoSerieMercado[];
  ibov: readonly PontoSerieMercado[];
  usdBrl: readonly PontoSerieMercado[];
}

export interface PontoMensalSerie {
  competencia: string;
  variacaoPct: number;
}

export type PontoIgpmMensal = PontoMensalSerie;

export interface AcumuladoMensalResumo {
  meses: PontoMensalSerie[];
  acumuladoPct: number | null;
}

export type SemanticaSerieMercado =
  'variacao_mensal' | 'taxa_diaria' | 'nivel_preco';

export interface NivelPrecoResumo extends AcumuladoMensalResumo {
  nivelInicial: number | null;
  nivelFinal: number | null;
}

export interface ConsolidacaoSerieResumo extends AcumuladoMensalResumo {
  nivelInicial: number | null;
  nivelFinal: number | null;
}

export interface Igpm12mResumo {
  acumulado12mPct: number | null;
  meses: PontoIgpmMensal[];
}

export interface EntradaRelatorioRisco {
  ativos: readonly AtivoCarteira[];
  posicoes: readonly PosicaoAtivo[];
  seriesPorAtivoId: ReadonlyMap<number, readonly PontoSerieMercado[]>;
  seriesMacro: SeriesMacroRisco;
  janela: JanelaRisco;
  custoVidaMensalMedioCents: number;
  dataReferencia: string;
}

export interface RiscoAtivoDetalhe {
  ativoId: number;
  codigo: string;
  nome: string;
  pesoPct: number;
  volatilidadeAnualizadaPct: number;
}

export interface InstituicaoFgcResumo {
  instituicao: string;
  totalCents: number;
  excessoCents: number;
  excedeu: boolean;
}

export interface PontoComparativo {
  data: string;
  carteiraBase100: number;
  cdiBase100: number;
  ipcaBase100: number;
  ibovBase100: number;
}

export interface RelatorioRiscoCarteira {
  janela: JanelaRisco;
  dataReferencia: string;
  amostraDias: number;
  valorTotalCarteiraCents: number;
  volatilidadeAnualizadaPct: number;
  beneficioDiversificacaoPct: number;
  sharpe: number | null;
  sortino: number | null;
  metodoVar: 'historico' | 'parametrico' | 'insuficiente';
  varDiario95Cents: number;
  varDiario99Cents: number;
  cvarDiario95Cents: number;
  varMensal95Cents: number;
  varDiario95Pct: number;
  varDiario99Pct: number;
  cvarDiario95Pct: number;
  varMensal95Pct: number;
  maxDrawdownPct: number;
  diasRecuperacaoMaxDrawdown: number | null;
  betaIbovespa: number | null;
  correlacaoIbovespa: number | null;
  indiceConcentracaoHhi: number;
  nivelConcentracaoHhi: 'baixo' | 'moderado' | 'alto';
  topConcentrados: Array<{
    ativoId: number;
    codigo: string;
    nome: string;
    pesoPct: number;
  }>;
  exposicaoFgc: {
    totalCobertoCents: number;
    excessoGlobalCents: number;
    excedeuGlobal: boolean;
    instituicoes: InstituicaoFgcResumo[];
  };
  reservaEmergencia: {
    totalLiquidoCents: number;
    custoVidaMensalMedioCents: number;
    mesesCobertura: number | null;
    status: 'critico' | 'atencao' | 'saudavel';
  };
  choqueJurosMais100BpsCents: number;
  riscosPorAtivo: RiscoAtivoDetalhe[];
  serieComparativa: PontoComparativo[];
  igpm: Igpm12mResumo;
}

function somarUmMesCompetencia(competencia: string): string {
  const [anoStr, mesStr] = competencia.split('-');
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  return mes === 12
    ? `${String(ano + 1).padStart(4, '0')}-01`
    : `${String(ano).padStart(4, '0')}-${String(mes + 1).padStart(2, '0')}`;
}

function normalizarQuantidadeMeses(quantidadeMeses: number): number {
  if (!Number.isFinite(quantidadeMeses)) return 12;
  return Math.min(24, Math.max(1, Math.trunc(quantidadeMeses)));
}

function saoCompetenciasConsecutivas(competencias: readonly string[]): boolean {
  for (let i = 1; i < competencias.length; i++) {
    if (somarUmMesCompetencia(competencias[i - 1]!) !== competencias[i]!) {
      return false;
    }
  }
  return true;
}

function finalizarAcumuladoMensal(
  meses: PontoMensalSerie[],
  janela: number,
): AcumuladoMensalResumo {
  if (meses.length < janela) {
    return { acumuladoPct: null, meses };
  }
  if (!saoCompetenciasConsecutivas(meses.map((mes) => mes.competencia))) {
    return { acumuladoPct: null, meses };
  }
  let fator = 1;
  for (const mes of meses) {
    fator *= 1 + mes.variacaoPct / 100;
  }
  return { acumuladoPct: (fator - 1) * 100, meses };
}

/**
 * Consolida uma série mensal até a competência de referência e calcula o
 * acumulado composto: ignora pontos futuros, agrupa por competência `YYYY-MM`
 * mantendo o último valor do mês, ordena cronologicamente e só calcula o
 * acumulado quando há `quantidadeMeses` competências consecutivas (sem lacunas).
 * Helper puro compartilhado entre o IGP-M 12m do risco e os indicadores de mercado.
 */
export function consolidarAcumuladoMensal(
  serie: readonly PontoSerieMercado[],
  competenciaReferencia: string,
  quantidadeMeses = 12,
): AcumuladoMensalResumo {
  const referencia = competenciaReferencia.slice(0, 7);
  const janela = normalizarQuantidadeMeses(quantidadeMeses);
  const porCompetencia = new Map<string, number>();
  const ordenada = [...serie].sort((a, b) => a.data.localeCompare(b.data));
  for (const ponto of ordenada) {
    const competencia = ponto.data.slice(0, 7);
    if (competencia > referencia) continue;
    if (!Number.isFinite(ponto.valorNum)) continue;
    porCompetencia.set(competencia, ponto.valorNum);
  }
  const competencias = [...porCompetencia.keys()].sort((a, b) =>
    a.localeCompare(b),
  );
  const ultimas = competencias.slice(-janela);
  const meses: PontoMensalSerie[] = ultimas.map((competencia) => ({
    competencia,
    variacaoPct: porCompetencia.get(competencia) ?? 0,
  }));
  return finalizarAcumuladoMensal(meses, janela);
}

/**
 * Consolida taxa percentual diária (CDI/SELIC): deduplica datas, ignora pontos
 * futuros/não finitos e fatores diários inválidos (`<= 0`), compõe os fatores
 * diários de cada competência em variação mensal percentual e só calcula o
 * acumulado da janela com `quantidadeMeses` meses consecutivos.
 */
export function consolidarTaxaDiariaMensal(
  serie: readonly PontoSerieMercado[],
  competenciaReferencia: string,
  quantidadeMeses = 12,
): AcumuladoMensalResumo {
  const referencia = competenciaReferencia.slice(0, 7);
  const janela = normalizarQuantidadeMeses(quantidadeMeses);
  const porData = new Map<string, number>();
  const ordenada = [...serie].sort((a, b) => a.data.localeCompare(b.data));
  for (const ponto of ordenada) {
    const competencia = ponto.data.slice(0, 7);
    if (competencia > referencia) continue;
    if (!Number.isFinite(ponto.valorNum)) continue;
    if (1 + ponto.valorNum / 100 <= 0) continue;
    porData.set(ponto.data, ponto.valorNum);
  }
  const fatorPorCompetencia = new Map<string, number>();
  for (const [data, taxaDiariaPct] of porData) {
    const competencia = data.slice(0, 7);
    const fator = 1 + taxaDiariaPct / 100;
    fatorPorCompetencia.set(
      competencia,
      (fatorPorCompetencia.get(competencia) ?? 1) * fator,
    );
  }
  const competencias = [...fatorPorCompetencia.keys()].sort((a, b) =>
    a.localeCompare(b),
  );
  const ultimas = competencias.slice(-janela);
  const meses: PontoMensalSerie[] = ultimas.map((competencia) => ({
    competencia,
    variacaoPct: ((fatorPorCompetencia.get(competencia) ?? 1) - 1) * 100,
  }));
  return finalizarAcumuladoMensal(meses, janela);
}

/**
 * Consolida séries de nível de preço (IBOV/USD_BRL): agrupa o último fechamento
 * válido (`> 0` e finito) por competência, converte variações entre fechamentos
 * consecutivos em percentual e só calcula o acumulado quando há `quantidadeMeses`
 * variações mensais consecutivas (usando o fechamento base do mês anterior à janela).
 */
export function consolidarNivelPrecoMensal(
  serie: readonly PontoSerieMercado[],
  competenciaReferencia: string,
  quantidadeMeses = 12,
): NivelPrecoResumo {
  const referencia = competenciaReferencia.slice(0, 7);
  const janela = normalizarQuantidadeMeses(quantidadeMeses);
  const porData = new Map<string, number>();
  const ordenada = [...serie].sort((a, b) => a.data.localeCompare(b.data));
  for (const ponto of ordenada) {
    const competencia = ponto.data.slice(0, 7);
    if (competencia > referencia) continue;
    if (!Number.isFinite(ponto.valorNum) || ponto.valorNum <= 0) continue;
    porData.set(ponto.data, ponto.valorNum);
  }
  const porCompetencia = new Map<string, number>();
  for (const [data, nivel] of porData) {
    porCompetencia.set(data.slice(0, 7), nivel);
  }
  const competencias = [...porCompetencia.keys()].sort((a, b) =>
    a.localeCompare(b),
  );
  const variacoes: Array<{
    competencia: string;
    variacaoPct: number;
    nivelInicial: number;
    nivelFinal: number;
  }> = [];
  for (let i = 1; i < competencias.length; i++) {
    const anterior = competencias[i - 1]!;
    const atual = competencias[i]!;
    if (somarUmMesCompetencia(anterior) !== atual) continue;
    const nivelInicial = porCompetencia.get(anterior)!;
    const nivelFinal = porCompetencia.get(atual)!;
    variacoes.push({
      competencia: atual,
      variacaoPct: (nivelFinal / nivelInicial - 1) * 100,
      nivelInicial,
      nivelFinal,
    });
  }
  const ultimas = variacoes.slice(-janela);
  const meses: PontoMensalSerie[] = ultimas.map(
    ({ competencia, variacaoPct }) => ({
      competencia,
      variacaoPct,
    }),
  );
  if (
    meses.length < janela ||
    !saoCompetenciasConsecutivas(meses.map((mes) => mes.competencia))
  ) {
    return { meses, acumuladoPct: null, nivelInicial: null, nivelFinal: null };
  }
  const nivelInicial = ultimas[0]!.nivelInicial;
  const nivelFinal = ultimas[ultimas.length - 1]!.nivelFinal;
  return {
    meses,
    acumuladoPct: (nivelFinal / nivelInicial - 1) * 100,
    nivelInicial,
    nivelFinal,
  };
}

/** Despacha a consolidação conforme a semântica real da série de mercado. */
export function consolidarSerieMercado(
  serie: readonly PontoSerieMercado[],
  competenciaReferencia: string,
  quantidadeMeses: number,
  semantica: SemanticaSerieMercado,
): ConsolidacaoSerieResumo {
  if (semantica === 'taxa_diaria') {
    const resumo = consolidarTaxaDiariaMensal(
      serie,
      competenciaReferencia,
      quantidadeMeses,
    );
    return { ...resumo, nivelInicial: null, nivelFinal: null };
  }
  if (semantica === 'nivel_preco') {
    return consolidarNivelPrecoMensal(
      serie,
      competenciaReferencia,
      quantidadeMeses,
    );
  }
  const resumo = consolidarAcumuladoMensal(
    serie,
    competenciaReferencia,
    quantidadeMeses,
  );
  return { ...resumo, nivelInicial: null, nivelFinal: null };
}

/**
 * Consolida o IGP-M mensal nos últimos 12 meses até a competência da data de
 * referência usando a regra pura compartilhada de consolidação mensal.
 */
function calcularIgpm12m(
  serie: readonly PontoSerieMercado[],
  dataReferencia: string,
): Igpm12mResumo {
  const resumo = consolidarAcumuladoMensal(
    serie,
    dataReferencia.slice(0, 7),
    12,
  );
  return { acumulado12mPct: resumo.acumuladoPct, meses: resumo.meses };
}

function recuarMeses(dataIso: string, meses: number): string {
  const [ano, mes, dia] = dataIso.split('-').map(Number);
  const totalMeses = ano * 12 + (mes - 1) - meses;
  const novoAno = Math.floor(totalMeses / 12);
  const novoMes = (((totalMeses % 12) + 12) % 12) + 1;
  const ultimoDia = new Date(Date.UTC(novoAno, novoMes, 0)).getUTCDate();
  const novoDia = Math.min(dia, ultimoDia);
  return `${novoAno}-${String(novoMes).padStart(2, '0')}-${String(novoDia).padStart(2, '0')}`;
}

function diasCorridosEntre(inicio: string, fim: string): number {
  const [a1, m1, d1] = inicio.split('-').map(Number);
  const [a2, m2, d2] = fim.split('-').map(Number);
  const ms1 = Date.UTC(a1, m1 - 1, d1);
  const ms2 = Date.UTC(a2, m2 - 1, d2);
  return Math.max(0, Math.round((ms2 - ms1) / 86_400_000));
}

function calcularRetornosDePrecos(
  serie: readonly PontoSerieMercado[],
  dataInicio: string,
  dataFim: string,
): Map<string, number> {
  const filtrada = serie
    .filter((p) => p.data >= dataInicio && p.data <= dataFim && p.valorNum > 0)
    .sort((a, b) => a.data.localeCompare(b.data));
  const retornos = new Map<string, number>();
  for (let i = 1; i < filtrada.length; i++) {
    const prev = filtrada[i - 1].valorNum;
    const curr = filtrada[i].valorNum;
    if (prev > 0) {
      retornos.set(filtrada[i].data, (curr - prev) / prev);
    }
  }
  return retornos;
}

function media(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  let soma = 0;
  for (const v of valores) soma += v;
  return soma / valores.length;
}

function covarianciaAmostral(
  xs: readonly number[],
  ys: readonly number[],
  mx: number,
  my: number,
): number {
  const n = xs.length;
  if (n < 2) return 0;
  let soma = 0;
  for (let i = 0; i < n; i++) {
    soma += (xs[i] - mx) * (ys[i] - my);
  }
  return soma / (n - 1);
}

function construirRetornosAtivo(
  ativo: AtivoCarteira,
  serieAtivo: readonly PontoSerieMercado[] | undefined,
  seriesMacro: SeriesMacroRisco,
  datasReferencia: readonly string[],
  dataInicio: string,
  dataFim: string,
): Map<string, number> {
  const ehRendaFixa =
    ativo.classe === 'renda_fixa' || ativo.classe === 'tesouro_direto';
  if (!ehRendaFixa || (serieAtivo && serieAtivo.length >= 2)) {
    if (serieAtivo && serieAtivo.length >= 2) {
      return calcularRetornosDePrecos(serieAtivo, dataInicio, dataFim);
    }
  }

  const retornos = new Map<string, number>();
  if (ativo.indexador === 'CDI') {
    const fator = ativo.taxaContratadaBps / 10_000;
    for (const p of seriesMacro.cdi) {
      if (p.data > dataInicio && p.data <= dataFim) {
        retornos.set(p.data, (p.valorNum / 100) * fator);
      }
    }
    return retornos;
  }

  if (ativo.indexador === 'SELIC') {
    const taxaBps = ativo.taxaContratadaBps;
    const fator = taxaBps === 0 ? 1 : taxaBps >= 5_000 ? taxaBps / 10_000 : 1;
    const spreadDia =
      taxaBps > 0 && taxaBps < 5_000
        ? Math.pow(1 + taxaBps / 10_000, 1 / 252) - 1
        : 0;
    for (const p of seriesMacro.selic) {
      if (p.data > dataInicio && p.data <= dataFim) {
        retornos.set(p.data, (p.valorNum / 100) * fator + spreadDia);
      }
    }
    return retornos;
  }

  if (ativo.indexador === 'PRE') {
    const taxaAnual = ativo.taxaContratadaBps / 10_000;
    const rDia = Math.pow(1 + taxaAnual, 1 / 252) - 1;
    for (const dt of datasReferencia) {
      retornos.set(dt, rDia);
    }
    return retornos;
  }

  if (ativo.indexador === 'IPCA') {
    const spreadAnual = ativo.taxaContratadaBps / 10_000;
    const fatorSpread = Math.pow(1 + spreadAnual, 1 / 252);
    const mapaIpca = new Map<string, number>();
    for (const p of seriesMacro.ipca) {
      mapaIpca.set(p.data.slice(0, 7), p.valorNum);
    }
    const meses = [...mapaIpca.keys()].sort((a, b) => a.localeCompare(b));
    const ultimoIpca =
      meses.length > 0 ? (mapaIpca.get(meses[meses.length - 1]) ?? 0) : 0;
    for (const dt of datasReferencia) {
      const ipcaMes = mapaIpca.get(dt.slice(0, 7)) ?? ultimoIpca;
      const fatorIpca = Math.pow(1 + ipcaMes / 100, 1 / 21);
      retornos.set(dt, fatorIpca * fatorSpread - 1);
    }
    return retornos;
  }

  return retornos;
}

export function calcularRelatorioRisco(
  entrada: EntradaRelatorioRisco,
): RelatorioRiscoCarteira {
  const mesesJanela =
    entrada.janela === '6m' ? 6 : entrada.janela === '12m' ? 12 : 24;
  const dataInicio = recuarMeses(entrada.dataReferencia, mesesJanela);
  const dataFim = entrada.dataReferencia;

  const mapaAtivos = new Map<number, AtivoCarteira>();
  for (const a of entrada.ativos) {
    mapaAtivos.set(a.id, a);
  }

  const posicoesAtivas = entrada.posicoes.filter(
    (p) => p.valorMercadoCents > 0,
  );
  let valorTotalCarteiraCents = 0;
  for (const p of posicoesAtivas) {
    valorTotalCarteiraCents += p.valorMercadoCents;
  }

  // Datas úteis base para ativos sem série diária explícita (ex: PRE/IPCA)
  const datasCdi = entrada.seriesMacro.cdi
    .filter((p) => p.data > dataInicio && p.data <= dataFim)
    .map((p) => p.data)
    .sort((a, b) => a.localeCompare(b));
  const datasReferenciaBase =
    datasCdi.length > 0 ? datasCdi : listarDiasUteisEntre(dataInicio, dataFim);

  // 1. Retornos diários por ativo com posição > 0
  const retornosPorAtivo = new Map<number, Map<string, number>>();
  const todasDatasSet = new Set<string>();

  for (const pos of posicoesAtivas) {
    const ativo = mapaAtivos.get(pos.ativoId);
    if (!ativo) continue;
    const serieAtivo = entrada.seriesPorAtivoId.get(pos.ativoId);
    const retMap = construirRetornosAtivo(
      ativo,
      serieAtivo,
      entrada.seriesMacro,
      datasReferenciaBase,
      dataInicio,
      dataFim,
    );
    retornosPorAtivo.set(pos.ativoId, retMap);
    for (const dt of retMap.keys()) {
      todasDatasSet.add(dt);
    }
  }

  // Alinhamento: usamos datas onde pelo menos os ativos com série histórica tenham pontos
  // (para evitar dias sem pregão em RV quando há RF junto).
  const ativosComRetorno = posicoesAtivas.filter(
    (p) => (retornosPorAtivo.get(p.ativoId)?.size ?? 0) > 0,
  );
  let datasAlinhadas = [...todasDatasSet].sort((a, b) => a.localeCompare(b));
  if (ativosComRetorno.length > 0) {
    const intersecao = datasAlinhadas.filter((dt) =>
      ativosComRetorno.every((p) => retornosPorAtivo.get(p.ativoId)?.has(dt)),
    );
    if (intersecao.length >= 2) {
      datasAlinhadas = intersecao;
    }
  }

  const amostraDias = datasAlinhadas.length;
  const pesos = posicoesAtivas.map((p) =>
    valorTotalCarteiraCents > 0
      ? p.valorMercadoCents / valorTotalCarteiraCents
      : 0,
  );

  // 2. Matriz de covariância e volatilidade
  const seriesAlinhadas: number[][] = posicoesAtivas.map((p) => {
    const mapa = retornosPorAtivo.get(p.ativoId);
    return datasAlinhadas.map((dt) => mapa?.get(dt) ?? 0);
  });
  const mediasAtivos = seriesAlinhadas.map((s) => media(s));

  let varianciaCarteiraDiaria = 0;
  const volatilidadesIndividuaisPct: number[] = [];

  for (let i = 0; i < posicoesAtivas.length; i++) {
    const varI =
      amostraDias >= 2
        ? covarianciaAmostral(
            seriesAlinhadas[i],
            seriesAlinhadas[i],
            mediasAtivos[i],
            mediasAtivos[i],
          )
        : 0;
    volatilidadesIndividuaisPct.push(
      Math.sqrt(Math.max(0, varI)) * Math.sqrt(252) * 100,
    );

    for (let j = 0; j < posicoesAtivas.length; j++) {
      const covIJ =
        amostraDias >= 2
          ? covarianciaAmostral(
              seriesAlinhadas[i],
              seriesAlinhadas[j],
              mediasAtivos[i],
              mediasAtivos[j],
            )
          : 0;
      varianciaCarteiraDiaria += pesos[i] * pesos[j] * covIJ;
    }
  }

  const volatilidadeAnualizadaPct =
    Math.sqrt(Math.max(0, varianciaCarteiraDiaria)) * Math.sqrt(252) * 100;

  let volMediaPonderada = 0;
  for (let i = 0; i < posicoesAtivas.length; i++) {
    volMediaPonderada += pesos[i] * volatilidadesIndividuaisPct[i];
  }
  const beneficioDiversificacaoPct =
    volMediaPonderada > 0
      ? Math.max(
          0,
          ((volMediaPonderada - volatilidadeAnualizadaPct) /
            volMediaPonderada) *
            100,
        )
      : 0;

  const riscosPorAtivo: RiscoAtivoDetalhe[] = posicoesAtivas.map(
    (pos, idx) => ({
      ativoId: pos.ativoId,
      codigo: pos.codigo,
      nome: pos.nome,
      pesoPct: pesos[idx] * 100,
      volatilidadeAnualizadaPct: volatilidadesIndividuaisPct[idx],
    }),
  );

  // 3. Série de retornos diários da carteira
  const retornosCarteira: number[] = [];
  for (let t = 0; t < amostraDias; t++) {
    let rp = 0;
    for (let i = 0; i < posicoesAtivas.length; i++) {
      rp += pesos[i] * seriesAlinhadas[i][t];
    }
    retornosCarteira.push(rp);
  }

  // 4. Sharpe e Sortino sobre CDI
  const mapaCdi = new Map<string, number>();
  for (const p of entrada.seriesMacro.cdi) {
    mapaCdi.set(p.data, p.valorNum / 100);
  }
  const cdiMedioDiario = mapaCdi.size > 0 ? media([...mapaCdi.values()]) : 0;

  let sharpe: number | null = null;
  let sortino: number | null = null;
  if (amostraDias >= 10) {
    const excessos = datasAlinhadas.map((dt, t) => {
      const rCdi = mapaCdi.get(dt) ?? cdiMedioDiario;
      return retornosCarteira[t] - rCdi;
    });
    const mediaExcesso = media(excessos);
    const varExcesso = covarianciaAmostral(
      excessos,
      excessos,
      mediaExcesso,
      mediaExcesso,
    );
    const sigmaExcesso = Math.sqrt(Math.max(0, varExcesso));
    sharpe =
      sigmaExcesso > 0 ? (mediaExcesso / sigmaExcesso) * Math.sqrt(252) : null;

    let somaDownsideSq = 0;
    for (const e of excessos) {
      if (e < 0) somaDownsideSq += e * e;
    }
    const sigmaDownside = Math.sqrt(somaDownsideSq / excessos.length);
    sortino =
      sigmaDownside > 0
        ? (mediaExcesso / sigmaDownside) * Math.sqrt(252)
        : null;
  }

  // 5. VaR & CVaR
  let metodoVar: 'historico' | 'parametrico' | 'insuficiente' = 'insuficiente';
  let varDiario95Pct = 0;
  let varDiario99Pct = 0;
  let cvarDiario95Pct = 0;

  if (amostraDias >= 20) {
    metodoVar = 'historico';
    const ordenados = [...retornosCarteira].sort((a, b) => a - b);
    const idx95 = Math.max(0, Math.floor(0.05 * ordenados.length) - 1);
    const idx99 = Math.max(0, Math.floor(0.01 * ordenados.length) - 1);
    varDiario95Pct = Math.max(0, -ordenados[idx95]) * 100;
    varDiario99Pct = Math.max(0, -ordenados[idx99]) * 100;
    const cauda = ordenados.slice(0, idx95 + 1);
    cvarDiario95Pct = Math.max(0, -media(cauda)) * 100;
  } else if (amostraDias >= 10) {
    metodoVar = 'parametrico';
    const mediaR = media(retornosCarteira);
    const sigmaR = Math.sqrt(
      Math.max(
        0,
        covarianciaAmostral(retornosCarteira, retornosCarteira, mediaR, mediaR),
      ),
    );
    varDiario95Pct = Math.max(0, -(mediaR - 1.64485 * sigmaR)) * 100;
    varDiario99Pct = Math.max(0, -(mediaR - 2.32635 * sigmaR)) * 100;
    cvarDiario95Pct = Math.max(0, -(mediaR - 2.0627 * sigmaR)) * 100;
  }

  const varMensal95Pct = varDiario95Pct * Math.sqrt(21);
  const varDiario95Cents = Math.round(
    (varDiario95Pct / 100) * valorTotalCarteiraCents,
  );
  const varDiario99Cents = Math.round(
    (varDiario99Pct / 100) * valorTotalCarteiraCents,
  );
  const cvarDiario95Cents = Math.round(
    (cvarDiario95Pct / 100) * valorTotalCarteiraCents,
  );
  const varMensal95Cents = Math.round(
    (varMensal95Pct / 100) * valorTotalCarteiraCents,
  );

  // 6. Max Drawdown & Dias de Recuperação
  let riqueza = 1;
  let pico = 1;
  let idxPico = 0;
  let maxDrawdown = 0;
  let idxPicoMaxDd = 0;
  let picoMaxDd = 1;
  let diasRecuperacaoMaxDrawdown: number | null = 0;

  const riquezas: number[] = [];
  for (let t = 0; t < retornosCarteira.length; t++) {
    riqueza *= 1 + retornosCarteira[t];
    riquezas.push(riqueza);
    if (riqueza >= pico) {
      pico = riqueza;
      idxPico = t;
    }
    const dd = pico > 0 ? (pico - riqueza) / pico : 0;
    if (dd > maxDrawdown) {
      maxDrawdown = dd;
      idxPicoMaxDd = idxPico;
      picoMaxDd = pico;
    }
  }

  if (maxDrawdown > 0) {
    let recuperouEm: number | null = null;
    for (let t = idxPicoMaxDd + 1; t < riquezas.length; t++) {
      if (riquezas[t] >= picoMaxDd) {
        recuperouEm = t - idxPicoMaxDd;
        break;
      }
    }
    diasRecuperacaoMaxDrawdown = recuperouEm;
  }
  const maxDrawdownPct = maxDrawdown * 100;

  // 7. Beta e Correlação vs IBOVESPA
  const retIbovMap = calcularRetornosDePrecos(
    entrada.seriesMacro.ibov,
    dataInicio,
    dataFim,
  );
  const paresCarteira: number[] = [];
  const paresIbov: number[] = [];
  for (let t = 0; t < datasAlinhadas.length; t++) {
    const rIbov = retIbovMap.get(datasAlinhadas[t]);
    if (rIbov !== undefined) {
      paresCarteira.push(retornosCarteira[t]);
      paresIbov.push(rIbov);
    }
  }
  let betaIbovespa: number | null = null;
  let correlacaoIbovespa: number | null = null;
  if (paresCarteira.length >= 10) {
    const mC = media(paresCarteira);
    const mI = media(paresIbov);
    const covCI = covarianciaAmostral(paresCarteira, paresIbov, mC, mI);
    const varI = covarianciaAmostral(paresIbov, paresIbov, mI, mI);
    const varC = covarianciaAmostral(paresCarteira, paresCarteira, mC, mC);
    if (varI > 0) {
      betaIbovespa = covCI / varI;
      if (varC > 0) {
        correlacaoIbovespa = covCI / (Math.sqrt(varC) * Math.sqrt(varI));
      }
    }
  }

  // 8. Concentração HHI
  let hhiSum = 0;
  const topConcentrados: Array<{
    ativoId: number;
    codigo: string;
    nome: string;
    pesoPct: number;
  }> = [];
  for (let i = 0; i < posicoesAtivas.length; i++) {
    const pesoPct = pesos[i] * 100;
    hhiSum += pesoPct * pesoPct;
    if (pesoPct > 20) {
      topConcentrados.push({
        ativoId: posicoesAtivas[i].ativoId,
        codigo: posicoesAtivas[i].codigo,
        nome: posicoesAtivas[i].nome,
        pesoPct,
      });
    }
  }
  topConcentrados.sort((a, b) => b.pesoPct - a.pesoPct);
  const indiceConcentracaoHhi = Math.round(hhiSum);
  const nivelConcentracaoHhi: 'baixo' | 'moderado' | 'alto' =
    indiceConcentracaoHhi < 1500
      ? 'baixo'
      : indiceConcentracaoHhi <= 2500
        ? 'moderado'
        : 'alto';

  // 9. Exposição FGC
  const porInstituicao = new Map<string, number>();
  let totalCobertoCents = 0;
  for (const pos of posicoesAtivas) {
    const ativo = mapaAtivos.get(pos.ativoId);
    if (!ativo || !ativo.cobertoFgc) continue;
    const chave = ativo.emissorCnpj ?? ativo.emissorNome ?? ativo.codigo;
    porInstituicao.set(
      chave,
      (porInstituicao.get(chave) ?? 0) + pos.valorMercadoCents,
    );
    totalCobertoCents += pos.valorMercadoCents;
  }
  const instituicoes: InstituicaoFgcResumo[] = [...porInstituicao.entries()]
    .map(([instituicao, totalCents]) => ({
      instituicao,
      totalCents,
      excessoCents: Math.max(0, totalCents - LIMITE_FGC_INSTITUICAO_CENTS),
      excedeu: totalCents > LIMITE_FGC_INSTITUICAO_CENTS,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);
  const excessoGlobalCents = Math.max(
    0,
    totalCobertoCents - LIMITE_FGC_GLOBAL_CENTS,
  );
  const excedeuGlobal = totalCobertoCents > LIMITE_FGC_GLOBAL_CENTS;

  // 10. Reserva de Emergência
  let totalLiquidoCents = 0;
  for (const pos of posicoesAtivas) {
    const ativo = mapaAtivos.get(pos.ativoId);
    if (!ativo) continue;
    if (
      ativo.liquidezDias <= 1 &&
      (ativo.indexador === 'CDI' || ativo.indexador === 'SELIC')
    ) {
      totalLiquidoCents += pos.valorMercadoCents;
    }
  }
  const custoVida = Math.max(0, entrada.custoVidaMensalMedioCents);
  const mesesCobertura = custoVida > 0 ? totalLiquidoCents / custoVida : null;
  const statusReserva: 'critico' | 'atencao' | 'saudavel' =
    mesesCobertura === null
      ? totalLiquidoCents === 0
        ? 'critico'
        : 'atencao'
      : mesesCobertura < 3
        ? 'critico'
        : mesesCobertura < 6
          ? 'atencao'
          : 'saudavel';

  // 11. Choque de Juros (+100 bps)
  let choqueJurosMais100BpsCents = 0;
  for (const pos of posicoesAtivas) {
    const ativo = mapaAtivos.get(pos.ativoId);
    if (!ativo || !ativo.dataVencimento) continue;
    if (ativo.indexador !== 'PRE' && ativo.indexador !== 'IPCA') continue;
    const anos =
      diasCorridosEntre(entrada.dataReferencia, ativo.dataVencimento) / 365;
    if (anos <= 0) continue;
    const taxaAnual =
      ativo.taxaContratadaBps / 10_000 +
      (ativo.indexador === 'IPCA' ? 0.045 : 0);
    const durationMod = anos / (1 + Math.max(0, taxaAnual));
    choqueJurosMais100BpsCents += Math.round(
      -durationMod * 0.01 * pos.valorMercadoCents,
    );
  }

  // 12. Série comparativa base 100
  const mapaIpca = new Map<string, number>();
  for (const p of entrada.seriesMacro.ipca) {
    mapaIpca.set(p.data.slice(0, 7), p.valorNum);
  }
  const mesesIpca = [...mapaIpca.keys()].sort((a, b) => a.localeCompare(b));
  const ultimoIpca =
    mesesIpca.length > 0
      ? (mapaIpca.get(mesesIpca[mesesIpca.length - 1]) ?? 0)
      : 0;

  let baseCarteira = 100;
  let baseCdi = 100;
  let baseIpca = 100;
  let baseIbov = 100;
  const serieComparativa: PontoComparativo[] = [];

  for (let t = 0; t < datasAlinhadas.length; t++) {
    const dt = datasAlinhadas[t];
    if (t > 0) {
      baseCarteira *= 1 + retornosCarteira[t];
      baseCdi *= 1 + (mapaCdi.get(dt) ?? cdiMedioDiario);
      const ipcaMes = mapaIpca.get(dt.slice(0, 7)) ?? ultimoIpca;
      baseIpca *= Math.pow(1 + ipcaMes / 100, 1 / 21);
      baseIbov *= 1 + (retIbovMap.get(dt) ?? 0);
    }
    serieComparativa.push({
      data: dt,
      carteiraBase100: Number(baseCarteira.toFixed(2)),
      cdiBase100: Number(baseCdi.toFixed(2)),
      ipcaBase100: Number(baseIpca.toFixed(2)),
      ibovBase100: Number(baseIbov.toFixed(2)),
    });
  }

  const igpm = calcularIgpm12m(
    entrada.seriesMacro.igpm,
    entrada.dataReferencia,
  );

  return {
    janela: entrada.janela,
    dataReferencia: entrada.dataReferencia,
    amostraDias,
    valorTotalCarteiraCents,
    volatilidadeAnualizadaPct,
    beneficioDiversificacaoPct,
    sharpe,
    sortino,
    metodoVar,
    varDiario95Cents,
    varDiario99Cents,
    cvarDiario95Cents,
    varMensal95Cents,
    varDiario95Pct,
    varDiario99Pct,
    cvarDiario95Pct,
    varMensal95Pct,
    maxDrawdownPct,
    diasRecuperacaoMaxDrawdown,
    betaIbovespa,
    correlacaoIbovespa,
    indiceConcentracaoHhi,
    nivelConcentracaoHhi,
    topConcentrados,
    exposicaoFgc: {
      totalCobertoCents,
      excessoGlobalCents,
      excedeuGlobal,
      instituicoes,
    },
    reservaEmergencia: {
      totalLiquidoCents,
      custoVidaMensalMedioCents: custoVida,
      mesesCobertura,
      status: statusReserva,
    },
    choqueJurosMais100BpsCents,
    riscosPorAtivo,
    serieComparativa,
    igpm,
  };
}
