/**
 * Domínio de Carteira de Investimentos — TS puro (R1).
 * Entidades imutáveis `AtivoCarteira` e `OperacaoInvestimento` e cálculo
 * determinístico de posição consolidada por ativo.
 */
import { RegraDeNegocioError } from "./erros.js";
import { Data } from "./vos.js";

export const ESCALA_QUANTIDADE_MICRO = 1_000_000;

export type ClasseAtivo =
  | "acao"
  | "fii"
  | "etf"
  | "bdr"
  | "renda_fixa"
  | "tesouro_direto"
  | "fundo"
  | "cripto"
  | "exterior";

export type IndexadorAtivo = "RV" | "CDI" | "SELIC" | "IPCA" | "PRE" | "USD";

export type MoedaAtivo = "BRL" | "USD";

export type TipoOperacaoInvestimento =
  | "compra"
  | "venda"
  | "aporte"
  | "resgate"
  | "provento";

export interface PontoSerieMercado {
  data: string;
  valorNum: number;
}

export interface SeriesCalculoPosicao {
  cdi?: readonly PontoSerieMercado[];
  selic?: readonly PontoSerieMercado[];
  ipca?: readonly PontoSerieMercado[];
  ativo?: readonly PontoSerieMercado[];
  usdBrl?: readonly PontoSerieMercado[];
}

export interface DadosAtivoCarteira {
  usuarioId: number;
  codigo: string;
  nome: string;
  classe: ClasseAtivo;
  indexador: IndexadorAtivo;
  taxaContratadaBps?: number;
  liquidezDias?: number;
  dataVencimento?: string | null;
  emissorNome?: string | null;
  emissorCnpj?: string | null;
  cobertoFgc?: boolean;
  moeda?: MoedaAtivo;
  precoAtualCentavos?: number | null;
  cotacaoAtualizadaEm?: string | null;
}

function limparTextoOpcional(valor: string | null | undefined): string | null {
  if (valor === null || valor === undefined) return null;
  const limpo = valor.trim();
  return limpo.length > 0 ? limpo : null;
}

export class AtivoCarteira {
  private constructor(
    readonly id: number,
    readonly usuarioId: number,
    readonly codigo: string,
    readonly nome: string,
    readonly classe: ClasseAtivo,
    readonly indexador: IndexadorAtivo,
    readonly taxaContratadaBps: number,
    readonly liquidezDias: number,
    readonly dataVencimento: string | null,
    readonly emissorNome: string | null,
    readonly emissorCnpj: string | null,
    readonly cobertoFgc: boolean,
    readonly moeda: MoedaAtivo,
    readonly precoAtualCentavos: number | null,
    readonly cotacaoAtualizadaEm: string | null,
    readonly criadoEm: string,
    readonly atualizadoEm: string,
  ) {}

  static criar(dados: DadosAtivoCarteira, agoraIso: string): AtivoCarteira {
    return AtivoCarteira.validarERestaurar({
      id: 0,
      usuarioId: dados.usuarioId,
      codigo: dados.codigo,
      nome: dados.nome,
      classe: dados.classe,
      indexador: dados.indexador,
      taxaContratadaBps: dados.taxaContratadaBps ?? 0,
      liquidezDias: dados.liquidezDias ?? 0,
      dataVencimento: dados.dataVencimento ?? null,
      emissorNome: dados.emissorNome ?? null,
      emissorCnpj: dados.emissorCnpj ?? null,
      cobertoFgc: dados.cobertoFgc ?? false,
      moeda: dados.moeda ?? "BRL",
      precoAtualCentavos: dados.precoAtualCentavos ?? null,
      cotacaoAtualizadaEm: dados.cotacaoAtualizadaEm ?? null,
      criadoEm: agoraIso,
      atualizadoEm: agoraIso,
    });
  }

  static restaurar(dados: {
    id: number;
    usuarioId: number;
    codigo: string;
    nome: string;
    classe: ClasseAtivo;
    indexador: IndexadorAtivo;
    taxaContratadaBps: number;
    liquidezDias: number;
    dataVencimento: string | null;
    emissorNome: string | null;
    emissorCnpj: string | null;
    cobertoFgc: boolean;
    moeda: MoedaAtivo;
    precoAtualCentavos: number | null;
    cotacaoAtualizadaEm: string | null;
    criadoEm: string;
    atualizadoEm: string;
  }): AtivoCarteira {
    return AtivoCarteira.validarERestaurar(dados);
  }

  private static validarERestaurar(dados: {
    id: number;
    usuarioId: number;
    codigo: string;
    nome: string;
    classe: ClasseAtivo;
    indexador: IndexadorAtivo;
    taxaContratadaBps: number;
    liquidezDias: number;
    dataVencimento: string | null;
    emissorNome: string | null;
    emissorCnpj: string | null;
    cobertoFgc: boolean;
    moeda: MoedaAtivo;
    precoAtualCentavos: number | null;
    cotacaoAtualizadaEm: string | null;
    criadoEm: string;
    atualizadoEm: string;
  }): AtivoCarteira {
    const codigo = dados.codigo.trim().toUpperCase();
    if (codigo.length === 0 || codigo.length > 40) {
      throw new RegraDeNegocioError("código do ativo deve ter entre 1 e 40 caracteres");
    }
    const nome = dados.nome.trim();
    if (nome.length === 0 || nome.length > 120) {
      throw new RegraDeNegocioError("nome do ativo deve ter entre 1 e 120 caracteres");
    }
    if (!Number.isSafeInteger(dados.taxaContratadaBps)) {
      throw new RegraDeNegocioError("taxa contratada em bps deve ser inteiro");
    }
    if (!Number.isSafeInteger(dados.liquidezDias) || dados.liquidezDias < 0) {
      throw new RegraDeNegocioError("liquidez em dias deve ser inteiro não negativo");
    }
    const dataVencimento = dados.dataVencimento ? Data.de(dados.dataVencimento).texto : null;
    if (
      dados.precoAtualCentavos !== null &&
      (!Number.isSafeInteger(dados.precoAtualCentavos) || dados.precoAtualCentavos < 0)
    ) {
      throw new RegraDeNegocioError("preço atual em centavos deve ser inteiro não negativo");
    }

    return new AtivoCarteira(
      dados.id,
      dados.usuarioId,
      codigo,
      nome,
      dados.classe,
      dados.indexador,
      dados.taxaContratadaBps,
      dados.liquidezDias,
      dataVencimento,
      limparTextoOpcional(dados.emissorNome),
      limparTextoOpcional(dados.emissorCnpj),
      dados.cobertoFgc,
      dados.moeda,
      dados.precoAtualCentavos,
      limparTextoOpcional(dados.cotacaoAtualizadaEm),
      dados.criadoEm,
      dados.atualizadoEm,
    );
  }

  editar(
    dados: Omit<DadosAtivoCarteira, "usuarioId">,
    agoraIso: string,
  ): AtivoCarteira {
    return AtivoCarteira.validarERestaurar({
      id: this.id,
      usuarioId: this.usuarioId,
      codigo: dados.codigo,
      nome: dados.nome,
      classe: dados.classe,
      indexador: dados.indexador,
      taxaContratadaBps: dados.taxaContratadaBps ?? this.taxaContratadaBps,
      liquidezDias: dados.liquidezDias ?? this.liquidezDias,
      dataVencimento:
        dados.dataVencimento !== undefined ? dados.dataVencimento : this.dataVencimento,
      emissorNome: dados.emissorNome !== undefined ? dados.emissorNome : this.emissorNome,
      emissorCnpj: dados.emissorCnpj !== undefined ? dados.emissorCnpj : this.emissorCnpj,
      cobertoFgc: dados.cobertoFgc ?? this.cobertoFgc,
      moeda: dados.moeda ?? this.moeda,
      precoAtualCentavos:
        dados.precoAtualCentavos !== undefined
          ? dados.precoAtualCentavos
          : this.precoAtualCentavos,
      cotacaoAtualizadaEm:
        dados.cotacaoAtualizadaEm !== undefined
          ? dados.cotacaoAtualizadaEm
          : this.cotacaoAtualizadaEm,
      criadoEm: this.criadoEm,
      atualizadoEm: agoraIso,
    });
  }

  atualizarCotacao(
    precoAtualCentavos: number,
    cotacaoAtualizadaEm: string,
    agoraIso: string,
  ): AtivoCarteira {
    return AtivoCarteira.validarERestaurar({
      id: this.id,
      usuarioId: this.usuarioId,
      codigo: this.codigo,
      nome: this.nome,
      classe: this.classe,
      indexador: this.indexador,
      taxaContratadaBps: this.taxaContratadaBps,
      liquidezDias: this.liquidezDias,
      dataVencimento: this.dataVencimento,
      emissorNome: this.emissorNome,
      emissorCnpj: this.emissorCnpj,
      cobertoFgc: this.cobertoFgc,
      moeda: this.moeda,
      precoAtualCentavos,
      cotacaoAtualizadaEm,
      criadoEm: this.criadoEm,
      atualizadoEm: agoraIso,
    });
  }
}

export interface DadosOperacaoInvestimento {
  usuarioId: number;
  ativoId: number;
  tipo: TipoOperacaoInvestimento;
  data: string;
  quantidadeMicro: number;
  precoUnitarioCentavos: number;
  taxasCentavos?: number;
  valorTotalCentavos?: number;
}

export class OperacaoInvestimento {
  private constructor(
    readonly id: number,
    readonly usuarioId: number,
    readonly ativoId: number,
    readonly tipo: TipoOperacaoInvestimento,
    readonly data: string,
    readonly quantidadeMicro: number,
    readonly precoUnitarioCentavos: number,
    readonly taxasCentavos: number,
    readonly valorTotalCentavos: number,
    readonly criadoEm: string,
    readonly atualizadoEm: string,
  ) {}

  static criar(dados: DadosOperacaoInvestimento, agoraIso: string): OperacaoInvestimento {
    const taxas = dados.taxasCentavos ?? 0;
    const calculado =
      Math.round((dados.quantidadeMicro / ESCALA_QUANTIDADE_MICRO) * dados.precoUnitarioCentavos) +
      taxas;
    const valorTotal = dados.valorTotalCentavos ?? calculado;
    return OperacaoInvestimento.validarERestaurar({
      id: 0,
      usuarioId: dados.usuarioId,
      ativoId: dados.ativoId,
      tipo: dados.tipo,
      data: dados.data,
      quantidadeMicro: dados.quantidadeMicro,
      precoUnitarioCentavos: dados.precoUnitarioCentavos,
      taxasCentavos: taxas,
      valorTotalCentavos: valorTotal,
      criadoEm: agoraIso,
      atualizadoEm: agoraIso,
    });
  }

  static restaurar(dados: {
    id: number;
    usuarioId: number;
    ativoId: number;
    tipo: TipoOperacaoInvestimento;
    data: string;
    quantidadeMicro: number;
    precoUnitarioCentavos: number;
    taxasCentavos: number;
    valorTotalCentavos: number;
    criadoEm: string;
    atualizadoEm: string;
  }): OperacaoInvestimento {
    return OperacaoInvestimento.validarERestaurar(dados);
  }

  private static validarERestaurar(dados: {
    id: number;
    usuarioId: number;
    ativoId: number;
    tipo: TipoOperacaoInvestimento;
    data: string;
    quantidadeMicro: number;
    precoUnitarioCentavos: number;
    taxasCentavos: number;
    valorTotalCentavos: number;
    criadoEm: string;
    atualizadoEm: string;
  }): OperacaoInvestimento {
    const dataValidada = Data.de(dados.data).texto;
    if (!Number.isSafeInteger(dados.quantidadeMicro) || dados.quantidadeMicro <= 0) {
      throw new RegraDeNegocioError("quantidade em micro-unidades deve ser inteiro positivo");
    }
    if (
      !Number.isSafeInteger(dados.precoUnitarioCentavos) ||
      dados.precoUnitarioCentavos < 0
    ) {
      throw new RegraDeNegocioError("preço unitário em centavos deve ser inteiro não negativo");
    }
    if (!Number.isSafeInteger(dados.taxasCentavos) || dados.taxasCentavos < 0) {
      throw new RegraDeNegocioError("taxas em centavos devem ser inteiro não negativo");
    }
    if (!Number.isSafeInteger(dados.valorTotalCentavos) || dados.valorTotalCentavos <= 0) {
      throw new RegraDeNegocioError("valor total em centavos deve ser inteiro positivo");
    }

    return new OperacaoInvestimento(
      dados.id,
      dados.usuarioId,
      dados.ativoId,
      dados.tipo,
      dataValidada,
      dados.quantidadeMicro,
      dados.precoUnitarioCentavos,
      dados.taxasCentavos,
      dados.valorTotalCentavos,
      dados.criadoEm,
      dados.atualizadoEm,
    );
  }
}

export interface PosicaoAtivo {
  ativoId: number;
  codigo: string;
  nome: string;
  classe: ClasseAtivo;
  indexador: IndexadorAtivo;
  moeda: MoedaAtivo;
  quantidadeMicro: number;
  precoMedioCents: number;
  valorInvestidoCents: number;
  proventosCents: number;
  valorMercadoCents: number;
  rentabilidadeCents: number;
  rentabilidadePct: number;
}

/** Conta dias úteis aproximados (segunda a sexta) estritamente em `(dataInicio, dataFim]`. */
export function listarDiasUteisEntre(dataInicio: string, dataFim: string): string[] {
  if (dataFim <= dataInicio) return [];
  const [anoIni, mesIni, diaIni] = dataInicio.split("-").map(Number);
  const [anoFim, mesFim, diaFim] = dataFim.split("-").map(Number);
  let atual = Date.UTC(anoIni, mesIni - 1, diaIni) + 86_400_000;
  const limite = Date.UTC(anoFim, mesFim - 1, diaFim);
  const dias: string[] = [];

  while (atual <= limite) {
    const d = new Date(atual);
    const dow = d.getUTCDay();
    if (dow >= 1 && dow <= 5) {
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(d.getUTCDate()).padStart(2, "0");
      dias.push(`${yyyy}-${mm}-${dd}`);
    }
    atual += 86_400_000;
  }
  return dias;
}

function ultimoValorSerie(
  serie: readonly PontoSerieMercado[] | undefined,
  dataLimite: string,
): number | null {
  if (!serie || serie.length === 0) return null;
  let ultimo: PontoSerieMercado | null = null;
  for (const p of serie) {
    if (p.data <= dataLimite && (ultimo === null || p.data > ultimo.data)) {
      ultimo = p;
    }
  }
  return ultimo ? ultimo.valorNum : null;
}

function mapearIpcaMensal(serie: readonly PontoSerieMercado[] | undefined): Map<string, number> {
  const mapa = new Map<string, number>();
  if (!serie) return mapa;
  const ordenada = [...serie].sort((a, b) => a.data.localeCompare(b.data));
  for (const p of ordenada) {
    mapa.set(p.data.slice(0, 7), p.valorNum);
  }
  return mapa;
}

function calcularValorCapitalizadoRendaFixa(
  ativo: AtivoCarteira,
  operacoesOrdenadas: readonly OperacaoInvestimento[],
  series: SeriesCalculoPosicao,
  dataReferencia: string,
): number {
  const opsRf = operacoesOrdenadas.filter(
    (op) =>
      op.data <= dataReferencia &&
      (op.tipo === "compra" || op.tipo === "aporte" || op.tipo === "venda" || op.tipo === "resgate"),
  );
  if (opsRf.length === 0) return 0;

  if (ativo.indexador === "CDI" || ativo.indexador === "SELIC") {
    const serieBase = ativo.indexador === "CDI" ? series.cdi : series.selic;
    const pontosOrdenados = [...(serieBase ?? [])]
      .filter((p) => p.data <= dataReferencia)
      .sort((a, b) => a.data.localeCompare(b.data));

    const taxaBps = ativo.taxaContratadaBps;
    const usarPercentual =
      ativo.indexador === "CDI" ? taxaBps / 10_000 : taxaBps === 0 ? 1 : taxaBps >= 5_000 ? taxaBps / 10_000 : 1;
    const spreadDia =
      ativo.indexador === "SELIC" && taxaBps > 0 && taxaBps < 5_000
        ? Math.pow(1 + taxaBps / 10_000, 1 / 252) - 1
        : 0;

    // Simulação cronológica dia a dia dos eventos + pontos da série
    const datasEventos = new Set<string>();
    for (const op of opsRf) datasEventos.add(op.data);
    for (const p of pontosOrdenados) datasEventos.add(p.data);
    const linhaTempo = [...datasEventos].sort((a, b) => a.localeCompare(b));

    const mapaOps = new Map<string, OperacaoInvestimento[]>();
    for (const op of opsRf) {
      const lista = mapaOps.get(op.data) ?? [];
      lista.push(op);
      mapaOps.set(op.data, lista);
    }
    const mapaTaxa = new Map<string, number>();
    for (const p of pontosOrdenados) {
      mapaTaxa.set(p.data, p.valorNum);
    }

    let saldo = 0;
    const primeiraDataOp = opsRf[0].data;
    for (const dt of linhaTempo) {
      if (dt < primeiraDataOp) continue;
      if (dt > primeiraDataOp) {
        const taxaDiaPct = mapaTaxa.get(dt);
        if (taxaDiaPct !== undefined && saldo > 0) {
          const fator = 1 + (taxaDiaPct / 100) * usarPercentual + spreadDia;
          saldo *= fator;
        }
      }
      const opsDia = mapaOps.get(dt);
      if (opsDia) {
        for (const op of opsDia) {
          if (op.tipo === "compra" || op.tipo === "aporte") {
            saldo += op.valorTotalCentavos;
          } else {
            saldo = Math.max(0, saldo - op.valorTotalCentavos);
          }
        }
      }
    }
    return Math.round(saldo);
  }

  if (ativo.indexador === "PRE") {
    const taxaAnual = ativo.taxaContratadaBps / 10_000;
    const fatorDia = Math.pow(1 + taxaAnual, 1 / 252);
    let saldo = 0;
    let dataCursor = opsRf[0].data;

    for (const op of opsRf) {
      if (op.data > dataCursor && saldo > 0) {
        const diasUteis = listarDiasUteisEntre(dataCursor, op.data).length;
        saldo *= Math.pow(fatorDia, diasUteis);
      }
      dataCursor = op.data;
      if (op.tipo === "compra" || op.tipo === "aporte") {
        saldo += op.valorTotalCentavos;
      } else {
        saldo = Math.max(0, saldo - op.valorTotalCentavos);
      }
    }
    if (dataReferencia > dataCursor && saldo > 0) {
      const diasRestantes = listarDiasUteisEntre(dataCursor, dataReferencia).length;
      saldo *= Math.pow(fatorDia, diasRestantes);
    }
    return Math.round(saldo);
  }

  if (ativo.indexador === "IPCA") {
    const spreadAnual = ativo.taxaContratadaBps / 10_000;
    const fatorSpreadDia = Math.pow(1 + spreadAnual, 1 / 252);
    const mapaIpca = mapearIpcaMensal(series.ipca);
    const mesesOrdenados = [...mapaIpca.keys()].sort((a, b) => a.localeCompare(b));
    const ultimoIpcaMes =
      mesesOrdenados.length > 0 ? (mapaIpca.get(mesesOrdenados[mesesOrdenados.length - 1]) ?? 0) : 0;

    let saldo = 0;
    let dataCursor = opsRf[0].data;

    const capitalizarPeriodo = (inicio: string, fim: string) => {
      if (fim <= inicio || saldo <= 0) return;
      const dias = listarDiasUteisEntre(inicio, fim);
      for (const dia of dias) {
        const mes = dia.slice(0, 7);
        const ipcaMesPct = mapaIpca.get(mes) ?? ultimoIpcaMes;
        const fatorIpcaDia = Math.pow(1 + ipcaMesPct / 100, 1 / 21);
        saldo *= fatorIpcaDia * fatorSpreadDia;
      }
    };

    for (const op of opsRf) {
      capitalizarPeriodo(dataCursor, op.data);
      dataCursor = op.data;
      if (op.tipo === "compra" || op.tipo === "aporte") {
        saldo += op.valorTotalCentavos;
      } else {
        saldo = Math.max(0, saldo - op.valorTotalCentavos);
      }
    }
    capitalizarPeriodo(dataCursor, dataReferencia);
    return Math.round(saldo);
  }

  return 0;
}

/** Calcula a posição consolidada de um ativo a partir de suas operações em ordem cronológica. */
export function calcularPosicaoAtivo(
  ativo: AtivoCarteira,
  operacoes: readonly OperacaoInvestimento[],
  series: SeriesCalculoPosicao,
  dataReferencia: string,
): PosicaoAtivo {
  const ordenadas = [...operacoes].sort((a, b) => {
    const cmp = a.data.localeCompare(b.data);
    return cmp !== 0 ? cmp : a.id - b.id;
  });

  let quantidadeMicro = 0;
  let custoTotalCents = 0;
  let proventosCents = 0;

  for (const op of ordenadas) {
    if (op.data > dataReferencia) continue;
    if (op.tipo === "compra" || op.tipo === "aporte") {
      quantidadeMicro += op.quantidadeMicro;
      custoTotalCents += op.valorTotalCentavos;
    } else if (op.tipo === "venda" || op.tipo === "resgate") {
      if (quantidadeMicro > 0) {
        const qtdVendida = Math.min(op.quantidadeMicro, quantidadeMicro);
        const custoRemovido = Math.round((custoTotalCents * qtdVendida) / quantidadeMicro);
        custoTotalCents = Math.max(0, custoTotalCents - custoRemovido);
        quantidadeMicro -= qtdVendida;
        if (quantidadeMicro === 0) {
          custoTotalCents = 0;
        }
      }
    } else if (op.tipo === "provento") {
      proventosCents += op.valorTotalCentavos;
    }
  }

  const valorInvestidoCents = Math.max(0, custoTotalCents);
  const precoMedioCents =
    quantidadeMicro > 0
      ? Math.round((valorInvestidoCents * ESCALA_QUANTIDADE_MICRO) / quantidadeMicro)
      : 0;

  let valorMercadoCents = 0;
  if (quantidadeMicro > 0) {
    const ehRendaFixa = ativo.classe === "renda_fixa" || ativo.classe === "tesouro_direto";
    const ptax = ativo.moeda === "USD" ? (ultimoValorSerie(series.usdBrl, dataReferencia) ?? 1) : 1;

    if (ehRendaFixa) {
      if (ativo.precoAtualCentavos !== null && ativo.precoAtualCentavos > 0) {
        valorMercadoCents = Math.round(
          (quantidadeMicro / ESCALA_QUANTIDADE_MICRO) * ativo.precoAtualCentavos * ptax,
        );
      } else if (
        ativo.indexador === "CDI" ||
        ativo.indexador === "SELIC" ||
        ativo.indexador === "PRE" ||
        ativo.indexador === "IPCA"
      ) {
        valorMercadoCents = calcularValorCapitalizadoRendaFixa(
          ativo,
          ordenadas,
          series,
          dataReferencia,
        );
      } else {
        valorMercadoCents = valorInvestidoCents;
      }
    } else {
      const ultimoFechamento = ultimoValorSerie(series.ativo, dataReferencia);
      const precoUnitarioCents =
        ativo.precoAtualCentavos !== null && ativo.precoAtualCentavos > 0
          ? ativo.precoAtualCentavos
          : ultimoFechamento !== null
            ? Math.round(ultimoFechamento * 100)
            : precoMedioCents;
      valorMercadoCents = Math.round(
        (quantidadeMicro / ESCALA_QUANTIDADE_MICRO) * precoUnitarioCents * ptax,
      );
    }
  }

  const rentabilidadeCents = valorMercadoCents + proventosCents - valorInvestidoCents;
  const rentabilidadePct =
    valorInvestidoCents > 0 ? (rentabilidadeCents / valorInvestidoCents) * 100 : 0;

  return {
    ativoId: ativo.id,
    codigo: ativo.codigo,
    nome: ativo.nome,
    classe: ativo.classe,
    indexador: ativo.indexador,
    moeda: ativo.moeda,
    quantidadeMicro,
    precoMedioCents,
    valorInvestidoCents,
    proventosCents,
    valorMercadoCents,
    rentabilidadeCents,
    rentabilidadePct,
  };
}
