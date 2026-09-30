/**
 * Lançamentos — SPEC-TECH Seção II §5.4 (`LancamentoListaDTO` publicado),
 * §5.5 (`?m=`), §5.6 (`chave_dedup` servidor-só, ABSENTO da entrada),
 * §5.7 (enum `tipo` desde o P0) e §8 (CRUD + pagar/desfazer-pagamento).
 */
import { z } from "zod";
import {
  centavosSchema,
  dataSchema,
  paginacaoQuerySchema,
  paginaSchema,
  referenciaSchema,
  statusLancamentoSchema,
} from "./common";

export const tipoLancamentoSchema = z.enum(["entrada", "saida", "transferencia"]);

const corpoLancamento = {
  tipo: tipoLancamentoSchema,
  descricao: z.string().trim().min(1, "obrigatório").max(120),
  valorCents: centavosSchema.refine((v) => v > 0, "valor deve ser maior que zero"),
  data: dataSchema,
  contaId: z.number().int().positive(),
  categoriaId: z.number().int().positive(),
  /** Obrigatório e ≠ conta de origem quando `tipo = transferencia` (DDL CHECK III §2.2). */
  contaDestinoId: z.number().int().positive().nullable().optional(),
} as const;

/** `POST /lancamentos` — `.strict()`: `chave_dedup`/`status`/`pagoEm` nunca são entrada (§5.6). */
export const criarLancamentoSchema = z
  .object(corpoLancamento)
  .strict()
  .superRefine((valor, ctx) => {
    if (valor.tipo === "transferencia") {
      if (valor.contaDestinoId == null) {
        ctx.addIssue({
          code: "custom",
          path: ["contaDestinoId"],
          message: "obrigatório para transferência",
        });
      } else if (valor.contaDestinoId === valor.contaId) {
        ctx.addIssue({
          code: "custom",
          path: ["contaDestinoId"],
          message: "deve ser diferente da conta de origem",
        });
      }
    } else if (valor.contaDestinoId != null) {
      ctx.addIssue({
        code: "custom",
        path: ["contaDestinoId"],
        message: "só existe em transferência",
      });
    }
  });

/** `PUT /lancamentos/:id` — PUT completo; pago entra em 409 (R2-amend, regra de domínio). */
export const atualizarLancamentoSchema = criarLancamentoSchema;

/**
 * `GET /lancamentos` — §5.4/§5.5: `page, pageSize, status, order, m`.
 * No P0 o front NÃO envia `m` na lista (veredito do Lex, rodada3:53 — filtro nasce no P1).
 */
export const listaLancamentosQuerySchema = paginacaoQuerySchema.extend({
  status: statusLancamentoSchema.optional(),
  m: z
    .string()
    .regex(/^(20\d{2})-(0[1-9]|1[0-2])$/, "competência no formato AAAA-MM")
    .optional(),
});

/**
 * `LancamentoListaDTO` — shape publicado em SPEC-TECH §5.4 (review-tech C2).
 * `status` derivado no servidor (`pago_em IS NULL`); `contaDestino` ≠ null só em transferência.
 */
export const lancamentoListaSchema = z.object({
  id: z.number().int(),
  tipo: tipoLancamentoSchema,
  descricao: z.string(),
  valorCents: centavosSchema,
  data: dataSchema,
  status: statusLancamentoSchema,
  pagoEm: z.iso.datetime().nullable(),
  conta: referenciaSchema,
  contaDestino: referenciaSchema.nullable(),
  categoria: referenciaSchema,
});

export const listaLancamentosSchema = paginaSchema(lancamentoListaSchema);

export type TipoLancamento = z.infer<typeof tipoLancamentoSchema>;
export type CriarLancamento = z.infer<typeof criarLancamentoSchema>;
export type AtualizarLancamento = z.infer<typeof atualizarLancamentoSchema>;
export type ListaLancamentosQuery = z.infer<typeof listaLancamentosQuerySchema>;
export type LancamentoLista = z.infer<typeof lancamentoListaSchema>;
export type ListaLancamentos = z.infer<typeof listaLancamentosSchema>;
