/**
 * Relatórios — SPEC-TECH Seção II §8: `GET /relatorios/resumo?m=`.
 * Shape P0 literal: 4 números de cima (Lex) + `porStatus` (cards, veredito A1)
 * + `atrasadosGlobais` (alerta R1a, C1/INC-14).
 * Bases: saldo = R1 pago; entradas/saídas/margem = comprometido pago+pendente (R4).
 */
import { z } from "zod";
import { centavosSchema, competenciaSchema } from "./common.js";

/** `?m=` default: mês atual pelo `Clock` do domínio (§5.5 — nunca `new Date()` no servidor). */
export const resumoQuerySchema = z
  .object({
    m: z
      .string()
      .regex(/^(20\d{2})-(0[1-9]|1[0-2])$/, "competência no formato AAAA-MM")
      .optional(),
    contaId: z.coerce.number().int().positive().optional(),
  })
  .strict();

export const resumoSchema = z.object({
  saldo: z.object({
    disponivelCents: centavosSchema,
    projetadoCents: centavosSchema,
  }),
  entradasCents: centavosSchema,
  saidasCents: centavosSchema,
  margemCents: centavosSchema,
  porStatus: z.object({
    pagoCents: centavosSchema,
    pendenteCents: centavosSchema,
    atrasadoCents: centavosSchema,
    qtdPago: z.number().int().min(0),
    qtdPendente: z.number().int().min(0),
    qtdAtrasado: z.number().int().min(0),
  }),
  /**
   * Escopo global (sem filtro de competência nem de tipo — SPEC-PROD §2.1, INC-14).
   * `totalCents = 0` → `desde: null` (front não renderiza linha de data fantasma).
   */
  atrasadosGlobais: z.object({
    totalCents: centavosSchema,
    desde: z
      .string()
      .regex(/^(20\d{2})-(0[1-9]|1[0-2])$/)
      .nullable(),
  }),
});

export const pontoEvolucaoSchema = z.object({
  competencia: competenciaSchema,
  entradasCents: centavosSchema,
  saidasCents: centavosSchema,
  margemCents: centavosSchema,
});

export const gastoCategoriaSchema = z.object({
  categoriaId: z.number().int(),
  categoriaNome: z.string(),
  totalCents: centavosSchema,
  percentual: z.number().min(0).max(100),
});

export const comprometimentoMesSchema = z.object({
  competencia: competenciaSchema,
  parcelasCartaoCents: centavosSchema,
  pendentesLancadosCents: centavosSchema,
  totalCents: centavosSchema,
  qtdParcelas: z.number().int().min(0),
});

export const graficosResumoSchema = z.object({
  competencia: competenciaSchema,
  evolucaoMensal: z.array(pontoEvolucaoSchema),
  gastosPorCategoria: z.array(gastoCategoriaSchema),
  comprometimentoFuturo: z.array(comprometimentoMesSchema),
});

export type ResumoQuery = z.infer<typeof resumoQuerySchema>;
export type Resumo = z.infer<typeof resumoSchema>;
export type PontoEvolucao = z.infer<typeof pontoEvolucaoSchema>;
export type GastoCategoria = z.infer<typeof gastoCategoriaSchema>;
export type ComprometimentoMes = z.infer<typeof comprometimentoMesSchema>;
export type GraficosResumo = z.infer<typeof graficosResumoSchema>;
