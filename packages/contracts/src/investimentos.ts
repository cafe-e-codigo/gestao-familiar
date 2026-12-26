/**
 * Contratos da Carteira de Investimentos e Análise Quantitativa de Riscos.
 */
import { z } from "zod";
import {
  centavosSchema,
  competenciaSchema,
  dataSchema,
  ordemSchema,
  paginaSchema,
} from "./common.js";

export const classeAtivoSchema = z.enum([
  "acao",
  "fii",
  "etf",
  "bdr",
  "renda_fixa",
  "tesouro_direto",
  "fundo",
  "cripto",
  "exterior",
]);

export const indexadorAtivoSchema = z.enum(["RV", "CDI", "SELIC", "IPCA", "PRE", "USD"]);

export const moedaAtivoSchema = z.enum(["BRL", "USD"]);

export const tipoOperacaoInvestimentoSchema = z.enum([
  "compra",
  "venda",
  "aporte",
  "resgate",
  "provento",
]);

export const janelaRiscoSchema = z.enum(["6m", "12m", "24m"]);

const codigoAtivoSchema = z.string().trim().min(1, "obrigatório").max(40);
const nomeAtivoSchema = z.string().trim().min(1, "obrigatório").max(120);

export const criarAtivoSchema = z
  .object({
    codigo: codigoAtivoSchema,
    nome: nomeAtivoSchema,
    classe: classeAtivoSchema,
    indexador: indexadorAtivoSchema,
    taxaContratadaBps: z.number().int().default(0),
    liquidezDias: z.number().int().min(0).default(0),
    dataVencimento: dataSchema.nullable().optional(),
    emissorNome: z.string().trim().max(120).nullable().optional(),
    emissorCnpj: z.string().trim().max(20).nullable().optional(),
    cobertoFgc: z.boolean().default(false),
    moeda: moedaAtivoSchema.default("BRL"),
    precoAtualCentavos: centavosSchema.nonnegative().nullable().optional(),
  })
  .strict();

export const atualizarAtivoSchema = z
  .object({
    codigo: codigoAtivoSchema,
    nome: nomeAtivoSchema,
    classe: classeAtivoSchema,
    indexador: indexadorAtivoSchema,
    taxaContratadaBps: z.number().int(),
    liquidezDias: z.number().int().min(0),
    dataVencimento: dataSchema.nullable().optional(),
    emissorNome: z.string().trim().max(120).nullable().optional(),
    emissorCnpj: z.string().trim().max(20).nullable().optional(),
    cobertoFgc: z.boolean(),
    moeda: moedaAtivoSchema,
    precoAtualCentavos: centavosSchema.nonnegative().nullable().optional(),
  })
  .strict();

export const ativoCarteiraSchema = z.object({
  id: z.number().int(),
  codigo: z.string(),
  nome: z.string(),
  classe: classeAtivoSchema,
  indexador: indexadorAtivoSchema,
  taxaContratadaBps: z.number().int(),
  liquidezDias: z.number().int().min(0),
  dataVencimento: dataSchema.nullable(),
  emissorNome: z.string().nullable(),
  emissorCnpj: z.string().nullable(),
  cobertoFgc: z.boolean(),
  moeda: moedaAtivoSchema,
  precoAtualCentavos: centavosSchema.nullable(),
  cotacaoAtualizadaEm: z.string().nullable(),
});

export const listaAtivosSchema = paginaSchema(ativoCarteiraSchema);

export const criarOperacaoSchema = z
  .object({
    ativoId: z.number().int().positive(),
    tipo: tipoOperacaoInvestimentoSchema,
    data: dataSchema,
    quantidadeMicro: z.number().int().positive(),
    precoUnitarioCentavos: centavosSchema.nonnegative(),
    taxasCentavos: centavosSchema.nonnegative().default(0),
    valorTotalCentavos: centavosSchema.positive().optional(),
  })
  .strict();

export const operacaoInvestimentoSchema = z.object({
  id: z.number().int(),
  ativoId: z.number().int(),
  codigoAtivo: z.string().optional(),
  nomeAtivo: z.string().optional(),
  tipo: tipoOperacaoInvestimentoSchema,
  data: dataSchema,
  quantidadeMicro: z.number().int().positive(),
  precoUnitarioCentavos: centavosSchema.nonnegative(),
  taxasCentavos: centavosSchema.nonnegative(),
  valorTotalCentavos: centavosSchema.positive(),
});

export const listaOperacoesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(100),
    order: ordemSchema.default("data_desc"),
    ativoId: z.coerce.number().int().positive().optional(),
    tipo: tipoOperacaoInvestimentoSchema.optional(),
    dataInicio: dataSchema.optional(),
    dataFim: dataSchema.optional(),
  })
  .strict();

export const listaOperacoesSchema = paginaSchema(operacaoInvestimentoSchema);

export const posicaoAtivoSchema = z.object({
  ativoId: z.number().int(),
  codigo: z.string(),
  nome: z.string(),
  classe: classeAtivoSchema,
  indexador: indexadorAtivoSchema,
  moeda: moedaAtivoSchema,
  quantidadeMicro: z.number().int().nonnegative(),
  precoMedioCents: centavosSchema.nonnegative(),
  valorInvestidoCents: centavosSchema.nonnegative(),
  proventosCents: centavosSchema.nonnegative(),
  valorMercadoCents: centavosSchema.nonnegative(),
  rentabilidadeCents: centavosSchema,
  rentabilidadePct: z.number(),
  pesoPct: z.number(),
});

export const alocacaoClasseSchema = z.object({
  classe: classeAtivoSchema,
  valorMercadoCents: centavosSchema.nonnegative(),
  pesoPct: z.number(),
});

export const alocacaoIndexadorSchema = z.object({
  indexador: indexadorAtivoSchema,
  valorMercadoCents: centavosSchema.nonnegative(),
  pesoPct: z.number(),
});

export const resumoCarteiraSchema = z.object({
  dataReferencia: dataSchema,
  valorTotalMercadoCents: centavosSchema.nonnegative(),
  valorTotalInvestidoCents: centavosSchema.nonnegative(),
  proventosAcumuladosCents: centavosSchema.nonnegative(),
  rentabilidadeTotalCents: centavosSchema,
  rentabilidadeTotalPct: z.number(),
  posicoes: z.array(posicaoAtivoSchema),
  alocacaoPorClasse: z.array(alocacaoClasseSchema),
  alocacaoPorIndexador: z.array(alocacaoIndexadorSchema),
});

export const riscoQuerySchema = z
  .object({
    janela: janelaRiscoSchema.default("12m"),
  })
  .strict();

export const riscoAtivoDetalheSchema = z.object({
  ativoId: z.number().int(),
  codigo: z.string(),
  nome: z.string(),
  pesoPct: z.number(),
  volatilidadeAnualizadaPct: z.number(),
});

export const instituicaoFgcResumoSchema = z.object({
  instituicao: z.string(),
  totalCents: centavosSchema.nonnegative(),
  excessoCents: centavosSchema.nonnegative(),
  excedeu: z.boolean(),
});

export const pontoComparativoSchema = z.object({
  data: dataSchema,
  carteiraBase100: z.number(),
  cdiBase100: z.number(),
  ipcaBase100: z.number(),
  ibovBase100: z.number(),
});

export const pontoIgpmMensalSchema = z.object({
  competencia: competenciaSchema.describe("competência mensal do IGP-M (AAAA-MM)"),
  variacaoPct: z.number().describe("variação percentual do IGP-M no mês"),
});

export const igpm12mSchema = z.object({
  acumulado12mPct: z
    .number()
    .nullable()
    .describe("acumulado composto do IGP-M nos últimos 12 meses (%) ou null se houver menos de 12 meses"),
  meses: z
    .array(pontoIgpmMensalSchema)
    .describe("variações mensais do IGP-M dos últimos 12 meses, do mais antigo ao mais recente"),
});

export const relatorioRiscoSchema = z.object({
  janela: janelaRiscoSchema,
  dataReferencia: dataSchema,
  amostraDias: z.number().int().nonnegative(),
  valorTotalCarteiraCents: centavosSchema.nonnegative(),
  volatilidadeAnualizadaPct: z.number(),
  beneficioDiversificacaoPct: z.number(),
  sharpe: z.number().nullable(),
  sortino: z.number().nullable(),
  metodoVar: z.enum(["historico", "parametrico", "insuficiente"]),
  varDiario95Cents: centavosSchema.nonnegative(),
  varDiario99Cents: centavosSchema.nonnegative(),
  cvarDiario95Cents: centavosSchema.nonnegative(),
  varMensal95Cents: centavosSchema.nonnegative(),
  varDiario95Pct: z.number(),
  varDiario99Pct: z.number(),
  cvarDiario95Pct: z.number(),
  varMensal95Pct: z.number(),
  maxDrawdownPct: z.number(),
  diasRecuperacaoMaxDrawdown: z.number().int().nonnegative().nullable(),
  betaIbovespa: z.number().nullable(),
  correlacaoIbovespa: z.number().nullable(),
  indiceConcentracaoHhi: z.number().int().min(0).max(10000),
  nivelConcentracaoHhi: z.enum(["baixo", "moderado", "alto"]),
  topConcentrados: z.array(
    z.object({
      ativoId: z.number().int(),
      codigo: z.string(),
      nome: z.string(),
      pesoPct: z.number(),
    }),
  ),
  exposicaoFgc: z.object({
    totalCobertoCents: centavosSchema.nonnegative(),
    excessoGlobalCents: centavosSchema.nonnegative(),
    excedeuGlobal: z.boolean(),
    instituicoes: z.array(instituicaoFgcResumoSchema),
  }),
  reservaEmergencia: z.object({
    totalLiquidoCents: centavosSchema.nonnegative(),
    custoVidaMensalMedioCents: centavosSchema.nonnegative(),
    mesesCobertura: z.number().nullable(),
    status: z.enum(["critico", "atencao", "saudavel"]),
  }),
  choqueJurosMais100BpsCents: centavosSchema,
  riscosPorAtivo: z.array(riscoAtivoDetalheSchema),
  serieComparativa: z.array(pontoComparativoSchema),
  igpm: igpm12mSchema.describe("IGP-M dos últimos 12 meses e acumulado composto"),
});

export const resultadoSincronizacaoSchema = z.object({
  atualizadoEm: z.string(),
  ativosAtualizados: z.number().int().nonnegative(),
  seriesAtualizadas: z.array(z.string()),
  avisos: z.array(z.string()),
});

export type ClasseAtivoContrato = z.infer<typeof classeAtivoSchema>;
export type IndexadorAtivoContrato = z.infer<typeof indexadorAtivoSchema>;
export type MoedaAtivoContrato = z.infer<typeof moedaAtivoSchema>;
export type TipoOperacaoInvestimentoContrato = z.infer<typeof tipoOperacaoInvestimentoSchema>;
export type JanelaRiscoContrato = z.infer<typeof janelaRiscoSchema>;
export type CriarAtivo = z.infer<typeof criarAtivoSchema>;
export type AtualizarAtivo = z.infer<typeof atualizarAtivoSchema>;
export type AtivoCarteiraDTO = z.infer<typeof ativoCarteiraSchema>;
export type ListaAtivos = z.infer<typeof listaAtivosSchema>;
export type CriarOperacao = z.infer<typeof criarOperacaoSchema>;
export type OperacaoInvestimentoDTO = z.infer<typeof operacaoInvestimentoSchema>;
export type ListaOperacoesQuery = z.infer<typeof listaOperacoesQuerySchema>;
export type ListaOperacoes = z.infer<typeof listaOperacoesSchema>;
export type PosicaoAtivoDTO = z.infer<typeof posicaoAtivoSchema>;
export type ResumoCarteira = z.infer<typeof resumoCarteiraSchema>;
export type RiscoQuery = z.infer<typeof riscoQuerySchema>;
export type PontoIgpmMensalDTO = z.infer<typeof pontoIgpmMensalSchema>;
export type Igpm12mDTO = z.infer<typeof igpm12mSchema>;
export type RelatorioRisco = z.infer<typeof relatorioRiscoSchema>;
export type ResultadoSincronizacao = z.infer<typeof resultadoSincronizacaoSchema>;
