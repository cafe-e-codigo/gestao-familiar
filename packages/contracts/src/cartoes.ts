/**
 * Cartões de Crédito & Importação de Faturas (PDF / XLSX).
 * Schemas Zod compartilhados (fonte única para backend, frontend e OpenAPI).
 */
import { z } from "zod";
import {
  centavosSchema,
  competenciaSchema,
  dataSchema,
  paginacaoQuerySchema,
  paginaSchema,
} from "./common.js";
import { lancamentoListaSchema } from "./lancamentos.js";

export const bandeiraCartaoSchema = z
  .string()
  .trim()
  .min(1, "obrigatório")
  .max(40, "máximo 40 caracteres");

const nomeCartaoSchema = z.string().trim().min(1, "obrigatório").max(60);
const ultimosDigitosSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "informe os 4 últimos dígitos");
const diaMesSchema = z.number().int().min(1).max(31);

export const criarCartaoSchema = z
  .object({
    nome: nomeCartaoSchema,
    bandeira: bandeiraCartaoSchema,
    ultimosDigitos: ultimosDigitosSchema,
    limiteCents: centavosSchema.min(1, "limite deve ser maior que zero"),
    diaFechamento: diaMesSchema,
    contaPagamentoId: z.number().int().positive(),
  })
  .strict();

export const atualizarCartaoSchema = criarCartaoSchema;

export const cartaoSchema = z.object({
  id: z.number().int(),
  nome: z.string(),
  bandeira: bandeiraCartaoSchema,
  ultimosDigitos: z.string(),
  limiteCents: centavosSchema,
  diaFechamento: z.number().int(),
  contaPagamentoId: z.number().int(),
  contaPagamentoNome: z.string(),
  limiteUtilizadoCents: centavosSchema,
  limiteDisponivelCents: centavosSchema,
  faturaAtualCents: centavosSchema,
  faturaAtualPendenteCents: centavosSchema,
  faturaAtualCompetencia: z.string().nullable(),
  faturaAtualStatus: z.enum(["vazia", "aberta", "fechada", "paga"]),
});

export const listaCartoesQuerySchema = paginacaoQuerySchema;
export const listaCartoesSchema = paginaSchema(cartaoSchema);

export const faturaQuerySchema = z
  .object({
    m: competenciaSchema.optional(),
  })
  .strict();

export const cartaoCompetenciaParamSchema = z
  .object({
    id: z.coerce.number().int().positive(),
    m: competenciaSchema,
  })
  .strict();

export const statusFaturaSchema = z.enum(["aberta", "fechada", "paga", "vazia"]);

export const itemFaturaSchema = lancamentoListaSchema.extend({
  parcelaAtual: z.number().int().min(1).nullable(),
  parcelaTotal: z.number().int().min(1).nullable(),
  cartaoTipo: z.string().nullable(),
  cartaoFinal: z.string().nullable(),
});

export const faturaResumoSchema = z.object({
  cartaoId: z.number().int(),
  competencia: competenciaSchema,
  status: statusFaturaSchema,
  dataFechamento: dataSchema,
  dataVencimento: dataSchema.nullable(),
  fechada: z.boolean(),
  totalCents: centavosSchema,
  pagoCents: centavosSchema,
  pendenteCents: centavosSchema,
  itens: z.array(itemFaturaSchema),
});

export const pagarFaturaSchema = z
  .object({
    contaPagamentoId: z.number().int().positive().optional(),
  })
  .strict();

export const fonteImportacaoSchema = z.enum(["pdf", "xlsx", "csv"]);

export const previaImportacaoBodySchema = z
  .object({
    competencia: competenciaSchema,
    senhaPdf: z.string().max(128).optional(),
    aba: z.string().max(120).optional(),
    colunaData: z.string().max(120).optional(),
    colunaDescricao: z.string().max(120).optional(),
    colunaValor: z.string().max(120).optional(),
    colunaParcela: z.string().max(120).optional(),
    colunaTipoCartao: z.string().max(120).optional(),
    colunaNumCartao: z.string().max(120).optional(),
  })
  .strict();

export const itemPreviaImportacaoSchema = z.object({
  chaveDedup: z.string(),
  data: dataSchema,
  descricao: z.string(),
  valorCents: centavosSchema,
  parcelaAtual: z.number().int().min(1).nullable(),
  parcelaTotal: z.number().int().min(1).nullable(),
  cartaoTipo: z.string().nullable(),
  cartaoFinal: z.string().nullable(),
  categoriaSugeridaId: z.number().int().positive().nullable(),
  duplicado: z.boolean(),
  atualizavel: z.boolean().default(false),
});

export const previaImportacaoRespostaSchema = z.object({
  arquivoHash: z.string(),
  arquivoNome: z.string(),
  fonte: fonteImportacaoSchema,
  competencia: competenciaSchema,
  dataVencimentoDetectada: dataSchema.nullable(),
  abasDisponiveis: z.array(z.string()),
  colunasDisponiveis: z.array(z.string()),
  mapeamentoUsado: z
    .object({
      colunaData: z.string().nullable(),
      colunaDescricao: z.string().nullable(),
      colunaValor: z.string().nullable(),
      colunaParcela: z.string().nullable(),
      colunaTipoCartao: z.string().nullable(),
      colunaNumCartao: z.string().nullable(),
    })
    .nullable(),
  itens: z.array(itemPreviaImportacaoSchema),
  totalCents: centavosSchema,
  qtdDuplicados: z.number().int().min(0),
});

export const itemConfirmarImportacaoSchema = z
  .object({
    chaveDedup: z.string().min(1).max(128),
    data: dataSchema,
    descricao: z.string().trim().min(1).max(120),
    valorCents: centavosSchema.min(1),
    categoriaId: z.number().int().positive(),
    parcelaAtual: z.number().int().min(1).nullable().optional(),
    parcelaTotal: z.number().int().min(1).nullable().optional(),
    cartaoTipo: z.string().max(40).nullable().optional(),
    cartaoFinal: z.string().max(4).nullable().optional(),
  })
  .strict();

export const confirmarImportacaoSchema = z
  .object({
    arquivoHash: z.string().min(1).max(128),
    arquivoNome: z.string().min(1).max(255),
    fonte: fonteImportacaoSchema,
    competencia: competenciaSchema,
    dataVencimento: dataSchema,
    itens: z.array(itemConfirmarImportacaoSchema).min(1, "selecione ao menos um item"),
  })
  .strict();

export const resultadoImportacaoSchema = z.object({
  importacaoId: z.number().int(),
  linhasTotal: z.number().int().min(0),
  linhasNovas: z.number().int().min(0),
  linhasAtualizadas: z.number().int().min(0).default(0),
  linhasIgnoradas: z.number().int().min(0),
});

export type BandeiraCartao = z.infer<typeof bandeiraCartaoSchema>;
export type CriarCartao = z.infer<typeof criarCartaoSchema>;
export type AtualizarCartao = z.infer<typeof atualizarCartaoSchema>;
export type Cartao = z.infer<typeof cartaoSchema>;
export type ListaCartoesQuery = z.infer<typeof listaCartoesQuerySchema>;
export type ListaCartoes = z.infer<typeof listaCartoesSchema>;
export type FaturaQuery = z.infer<typeof faturaQuerySchema>;
export type StatusFatura = z.infer<typeof statusFaturaSchema>;
export type ItemFatura = z.infer<typeof itemFaturaSchema>;
export type FaturaResumo = z.infer<typeof faturaResumoSchema>;
export type PagarFatura = z.infer<typeof pagarFaturaSchema>;
export type FonteImportacao = z.infer<typeof fonteImportacaoSchema>;
export type PreviaImportacaoBody = z.infer<typeof previaImportacaoBodySchema>;
export type ItemPreviaImportacao = z.infer<typeof itemPreviaImportacaoSchema>;
export type PreviaImportacaoResposta = z.infer<typeof previaImportacaoRespostaSchema>;
export type ConfirmarImportacao = z.infer<typeof confirmarImportacaoSchema>;
export type ResultadoImportacao = z.infer<typeof resultadoImportacaoSchema>;
