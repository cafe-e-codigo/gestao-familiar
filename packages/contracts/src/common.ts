/**
 * Schemas compartilhados do contrato — SPEC-TECH Seção II §5 (formatos e convenções).
 * Fonte única: o front consome via `z.infer` + `import type` (§3).
 */
import { z } from "zod";

/** `?m=` — competência `YYYY-MM` (regex do Spidey, §5.5: `^(20\d{2})-(0[1-9]|1[0-2])$`). */
export const REGEX_COMPETENCIA = /^(20\d{2})-(0[1-9]|1[0-2])$/;

export const competenciaSchema = z
  .string()
  .regex(REGEX_COMPETENCIA, "competência no formato AAAA-MM (2000-01 a 2099-12)");

/** `data` — `YYYY-MM-DD` sem fuso, dia de calendário pt-BR (§5.2). */
export const dataSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "data no formato AAAA-MM-DD")
  .refine((valor) => {
    const [ano, mes, dia] = valor.split("-").map(Number);
    const utc = Date.UTC(ano, mes - 1, dia);
    const reconstituida = new Date(utc);
    return (
      reconstituida.getUTCFullYear() === ano &&
      reconstituida.getUTCMonth() === mes - 1 &&
      reconstituida.getUTCDate() === dia
    );
  }, "data de calendário inválida");

/** Valor monetário em centavos (inteiro, moeda BRL fixa — §5.1; float e decimal string recusados). */
export const centavosSchema = z
  .number()
  .int("use centavos inteiros")
  .multipleOf(1);

/** Enum de status derivado (`pago_em IS NULL` — §5.4; `atrasado` NUNCA é valor de filtro). */
export const statusLancamentoSchema = z.enum(["pago", "pendente"]);

/** Ordenação canônica das listas (§5.4 — `order`, nunca `sort`). */
export const ordemSchema = z.enum(["data_asc", "data_desc"]);

/**
 * Query de paginação das listas (§5.4): `page` default 1 · `pageSize` default 100
 * (máximo 100 — teto é contrato) · `order` default `data_desc`.
 * `.strict()`: chave não declarada → 400 (§6.1).
 */
export const paginacaoQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(100),
    order: ordemSchema.default("data_desc"),
  })
  .strict();

/** Envelope de resposta de toda `GET` de lista (§5.4). */
export const paginaSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    itens: z.array(item),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
  });

/** Referência de recurso enxuto usado dentro de DTOs (`conta: {id, nome}`). */
export const referenciaSchema = z.object({
  id: z.number().int(),
  nome: z.string(),
});

/** `:id` de rota — coercido da string do path (§6.1: params também passam por Zod). */
export const idParamSchema = z
  .object({ id: z.coerce.number().int().positive() })
  .strict();
