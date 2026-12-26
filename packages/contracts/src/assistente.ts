/**
 * Assistente de IA & Radar Financeiro — schemas Zod compartilhados (ADR-05).
 */
import { z } from "zod";
import { centavosSchema, competenciaSchema, dataSchema } from "./common.js";
import { codigoProblemaSchema, erroCampoSchema } from "./erros.js";
import { criarLancamentoSchema, tipoLancamentoSchema } from "./lancamentos.js";
import { janelaRiscoSchema } from "./investimentos.js";

// ─── Radar Financeiro ────────────────────────────────────────────────────────

export const radarItemLancamentoSchema = z.object({
  id: z.number().int().positive(),
  tipo: tipoLancamentoSchema,
  descricao: z.string(),
  valorCents: centavosSchema,
  dataEfetiva: dataSchema,
  contaId: z.number().int().positive(),
  contaNome: z.string(),
  categoriaId: z.number().int().positive(),
  categoriaNome: z.string(),
});

export const radarFaturaFechadaSchema = z.object({
  cartaoId: z.number().int().positive(),
  cartaoNome: z.string(),
  competencia: competenciaSchema,
  dataFechamento: dataSchema,
  dataVencimento: dataSchema.nullable(),
  pendenteCents: centavosSchema,
  qtdItensPendentes: z.number().int().min(1),
});

export const radarImportacaoFaltanteSchema = z.object({
  origemTipo: z.enum(["conta", "cartao"]),
  origemId: z.number().int().positive(),
  origemNome: z.string(),
  competencia: competenciaSchema,
});

export const radarRespostaSchema = z.object({
  referenciaData: dataSchema,
  referenciaCompetencia: competenciaSchema,
  atrasados: z.array(radarItemLancamentoSchema),
  vencendoEm7Dias: z.array(radarItemLancamentoSchema),
  faturasFechadasNaoPagas: z.array(radarFaturaFechadaSchema),
  importacoesFaltantes: z.array(radarImportacaoFaltanteSchema),
});

// ─── Propostas HITL ──────────────────────────────────────────────────────────

export const acaoPropostaHitlSchema = z.enum([
  "criar_lancamento",
  "pagar_lancamento",
  "pagar_fatura",
]);

export const statusPropostaHitlSchema = z.enum([
  "pendente",
  "confirmada",
  "cancelada",
  "expirada",
  "falhou",
]);

export const propostaHitlSchema = z.object({
  id: z.number().int().positive(),
  conversaId: z.number().int().positive().nullable(),
  acao: acaoPropostaHitlSchema,
  payloadSnapshot: z.record(z.string(), z.unknown()),
  payloadHash: z.string(),
  resumoLegivel: z.string(),
  destaqueAtencao: z.boolean(),
  status: statusPropostaHitlSchema,
  chaveIdempotencia: z.string(),
  expiraEm: z.string(),
  executadaEm: z.string().nullable(),
  criadoEm: z.string(),
});

export const confirmarPropostaBodySchema = z
  .object({
    payload: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const confirmarPropostaRespostaSchema = z.object({
  proposta: propostaHitlSchema,
  resultado: z.record(z.string(), z.unknown()).nullable(),
});

export const cancelarPropostaRespostaSchema = z.object({
  proposta: propostaHitlSchema,
});

// ─── Conversas e Mensagens ───────────────────────────────────────────────────

export const papelMensagemIaSchema = z.enum(["usuario", "assistente"]);

export const conversaResumoSchema = z.object({
  id: z.number().int().positive(),
  titulo: z.string().nullable(),
  criadoEm: z.string(),
  atualizadoEm: z.string(),
});

export const criarConversaBodySchema = z
  .object({
    titulo: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const criarConversaRespostaSchema = conversaResumoSchema;

export const listaConversasSchema = z.object({
  itens: z.array(conversaResumoSchema),
});

export const mensagemIaSchema = z.object({
  id: z.number().int().positive(),
  conversaId: z.number().int().positive(),
  papel: papelMensagemIaSchema,
  conteudo: z.string(),
  modelo: z.string().nullable(),
  tokensEntrada: z.number().int().nullable(),
  tokensSaida: z.number().int().nullable(),
  custoEstimadoCentavos: z.number().int().min(0),
  latenciaMs: z.number().int().nullable(),
  criadoEm: z.string(),
});

export const conversaDetalheSchema = z.object({
  conversa: conversaResumoSchema,
  mensagens: z.array(mensagemIaSchema),
  propostas: z.array(propostaHitlSchema),
});

/** Contexto auxiliar da tela onde o chat foi aberto (orientação; nunca instrução). */
export const contextoAssistenteSchema = z
  .object({
    rota: z.string().trim().max(200).optional(),
    competencia: competenciaSchema.optional(),
    contaId: z.number().int().positive().optional(),
    cartaoId: z.number().int().positive().optional(),
  })
  .strict();

export const enviarMensagemSchema = z
  .object({
    conteudo: z
      .string()
      .trim()
      .min(1, "mensagem obrigatória")
      .max(4000, "máximo 4000 caracteres"),
    contexto: contextoAssistenteSchema.optional(),
  })
  .strict();

export const turnoAssistenteRespostaSchema = z.object({
  conversa: conversaResumoSchema,
  mensagemUsuario: mensagemIaSchema,
  mensagemAssistente: mensagemIaSchema,
  propostas: z.array(propostaHitlSchema),
});

// ─── Streaming NDJSON do turno do assistente ─────────────────────────────────

export const etapaProgressoAssistenteSchema = z.enum([
  "consultando_dados",
  "executando_ferramenta",
  "montando_resposta",
]);

export const eventoProgressoAssistenteSchema = z.object({
  tipo: z.literal("progresso"),
  etapa: etapaProgressoAssistenteSchema,
  detalhe: z.string().optional(),
});

export const eventoFinalAssistenteSchema = z.object({
  tipo: z.literal("final"),
  turno: turnoAssistenteRespostaSchema,
});

export const eventoErroAssistenteSchema = z.object({
  tipo: z.literal("erro"),
  status: z.number().int().min(400).max(599),
  detail: z.string().nullable(),
  code: codigoProblemaSchema.nullable(),
  errosCampo: z.array(erroCampoSchema).optional(),
});

export const eventoAssistenteStreamSchema = z.discriminatedUnion("tipo", [
  eventoProgressoAssistenteSchema,
  eventoFinalAssistenteSchema,
  eventoErroAssistenteSchema,
]);

// ─── Schemas de Entrada das Tools do Assistente ──────────────────────────────

export const toolCriarLancamentoSchema = criarLancamentoSchema;

export const toolPagarLancamentoSchema = z
  .object({
    lancamentoId: z.number().int().positive(),
    pagoEm: dataSchema.optional(),
  })
  .strict();

export const toolPagarFaturaSchema = z
  .object({
    cartaoId: z.number().int().positive(),
    competencia: competenciaSchema,
    contaPagamentoId: z.number().int().positive().optional(),
  })
  .strict();

export const toolConsultarResumoSchema = z
  .object({
    competencia: competenciaSchema.optional(),
  })
  .strict();

export const toolListarLancamentosSchema = z
  .object({
    competencia: competenciaSchema.optional(),
    status: z.enum(["pago", "pendente"]).optional(),
    tipo: tipoLancamentoSchema.optional(),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(50).default(20),
  })
  .strict();

export const toolListarContasSchema = z.object({}).strict();
export const toolListarCategoriasSchema = z.object({}).strict();
export const toolListarCartoesSchema = z.object({}).strict();

export const toolConsultarFaturaSchema = z
  .object({
    cartaoId: z.number().int().positive(),
    competencia: competenciaSchema.optional(),
  })
  .strict();

export const toolConsultarRadarSchema = z.object({}).strict();

export const codigoIndicadorMercadoSchema = z.enum([
  "IGP_M",
  "IPCA",
  "CDI",
  "SELIC",
  "IBOV",
  "USD_BRL",
]);

export const toolBuscarCapacidadesSchema = z
  .object({
    consulta: z.string().trim().min(1, "consulta obrigatória").max(200),
  })
  .strict();

export const toolConsultarCarteiraInvestimentosSchema = z.object({}).strict();

export const toolConsultarRiscoCarteiraSchema = z
  .object({
    janela: janelaRiscoSchema.optional(),
  })
  .strict();

export const toolConsultarIndicadoresMercadoSchema = z
  .object({
    codigo: codigoIndicadorMercadoSchema,
    meses: z.number().int().min(1).max(24).default(12),
  })
  .strict();

export const toolConsultarGraficosSchema = z
  .object({
    mes: competenciaSchema.optional(),
    contaId: z.number().int().positive().optional(),
  })
  .strict();

export const toolConsultarExtratoContaSchema = z
  .object({
    contaId: z.number().int().positive(),
    mes: competenciaSchema.optional(),
  })
  .strict();

export const toolSchemasEntrada = {
  criar_lancamento: toolCriarLancamentoSchema,
  pagar_lancamento: toolPagarLancamentoSchema,
  pagar_fatura: toolPagarFaturaSchema,
  consultar_resumo: toolConsultarResumoSchema,
  listar_lancamentos: toolListarLancamentosSchema,
  listar_contas: toolListarContasSchema,
  listar_categorias: toolListarCategoriasSchema,
  listar_cartoes: toolListarCartoesSchema,
  consultar_fatura: toolConsultarFaturaSchema,
  consultar_radar: toolConsultarRadarSchema,
  buscar_capacidades: toolBuscarCapacidadesSchema,
  consultar_carteira_investimentos: toolConsultarCarteiraInvestimentosSchema,
  consultar_risco_carteira: toolConsultarRiscoCarteiraSchema,
  consultar_indicadores_mercado: toolConsultarIndicadoresMercadoSchema,
  consultar_graficos: toolConsultarGraficosSchema,
  consultar_extrato_conta: toolConsultarExtratoContaSchema,
} as const;

export type NomeToolAssistente = keyof typeof toolSchemasEntrada;

export type RadarItemLancamento = z.infer<typeof radarItemLancamentoSchema>;
export type RadarFaturaFechada = z.infer<typeof radarFaturaFechadaSchema>;
export type RadarImportacaoFaltante = z.infer<typeof radarImportacaoFaltanteSchema>;
export type RadarResposta = z.infer<typeof radarRespostaSchema>;
export type AcaoPropostaHitl = z.infer<typeof acaoPropostaHitlSchema>;
export type StatusPropostaHitl = z.infer<typeof statusPropostaHitlSchema>;
export type PropostaHitl = z.infer<typeof propostaHitlSchema>;
export type ConfirmarPropostaBody = z.infer<typeof confirmarPropostaBodySchema>;
export type ConfirmarPropostaResposta = z.infer<typeof confirmarPropostaRespostaSchema>;
export type CancelarPropostaResposta = z.infer<typeof cancelarPropostaRespostaSchema>;
export type ConversaResumo = z.infer<typeof conversaResumoSchema>;
export type MensagemIa = z.infer<typeof mensagemIaSchema>;
export type ConversaDetalhe = z.infer<typeof conversaDetalheSchema>;
export type ContextoAssistente = z.infer<typeof contextoAssistenteSchema>;
export type EnviarMensagem = z.infer<typeof enviarMensagemSchema>;
export type TurnoAssistenteResposta = z.infer<typeof turnoAssistenteRespostaSchema>;
export type EtapaProgressoAssistente = z.infer<typeof etapaProgressoAssistenteSchema>;
export type EventoProgressoAssistente = z.infer<typeof eventoProgressoAssistenteSchema>;
export type EventoFinalAssistente = z.infer<typeof eventoFinalAssistenteSchema>;
export type EventoErroAssistente = z.infer<typeof eventoErroAssistenteSchema>;
export type EventoAssistenteStream = z.infer<typeof eventoAssistenteStreamSchema>;
