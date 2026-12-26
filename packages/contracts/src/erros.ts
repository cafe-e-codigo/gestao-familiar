/**
 * Erros — RFC 9457 `application/problem+json` (SPEC-TECH Seção II §7).
 * `code` = extensão aceita pelo veredito A2: enum FECHADO, opcional,
 * cresce só quando uma regra de domínio decidir o código (Stark+Lex).
 */
import { z } from "zod";

/** Membros iniciais do enum fechado (§7). `mes-fechado` nasce com R6 (P2). */
export const codigoProblemaSchema = z.enum([
  "lancamento-pago",
  "registro-duplicado",
  "ja-configurado",
  "mes-fechado",
  "proposta-expirada",
  "proposta-ja-processada",
  "cota-excedida",
  "ia-indisponivel",
  "ia-timeout",
  "origem-invalida",
  "mercado-indisponivel",
]);

export type CodigoProblema = z.infer<typeof codigoProblemaSchema>;

/** Campo-a-campo do 400 (`errors[]` só no validation-error — §7). */
export const erroCampoSchema = z.object({
  field: z.string(),
  message: z.string(),
});

/** Corpo de todo não-2xx (§7). `title` fixa por `type` em pt-BR; `detail` pt-BR para humanos. */
export const problemSchema = z.object({
  type: z.string().regex(/^\/problems\/[a-z-]+$/, "type = /problems/<slug>"),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  detail: z.string().optional(),
  instance: z.string().optional(),
  code: codigoProblemaSchema.optional(),
  errors: z.array(erroCampoSchema).optional(),
});

export type Problem = z.infer<typeof problemSchema>;
